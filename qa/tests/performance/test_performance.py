"""Performance & Web Vitals (Lab/Dev) + API Latency QA tests."""
from __future__ import annotations

import time
from typing import Any

import requests

from fixtures.config import (
    API_BASE_URL,
    WEB_BASE_URL,
    CheckResult,
    authenticate_page,
    get_clerk_jwt_from_page,
    wait_settled,
)


PERF_METRICS_JS = """() => {
  const nav = performance.getEntriesByType('navigation')[0];
  const paints = performance.getEntriesByType('paint');
  const fcpEntry = paints.find(p => p.name === 'first-contentful-paint');
  const resources = performance.getEntriesByType('resource');
  const totalBytes = resources.reduce((acc, r) => acc + (r.transferSize || 0), 0);
  const largeResources = resources
    .filter(r => (r.transferSize || 0) > 300_000)
    .map(r => ({ name: r.name.split('/').slice(-1)[0].slice(0, 40), kb: Math.round((r.transferSize || 0) / 1024) }));

  return {
    ttfb_ms: nav ? Math.round(nav.responseStart - nav.requestStart) : null,
    dom_interactive_ms: nav ? Math.round(nav.domInteractive) : null,
    load_ms: nav ? Math.round(nav.loadEventEnd) : null,
    fcp_ms: fcpEntry ? Math.round(fcpEntry.startTime) : null,
    lcp_ms: window.__qaLcp ? Math.round(window.__qaLcp) : null,
    cls: window.__qaCls !== undefined ? Number(window.__qaCls.toFixed(4)) : null,
    resource_count: resources.length,
    total_transfer_kb: Math.round(totalBytes / 1024),
    large_resources: largeResources.slice(0, 5),
  };
}"""


VITALS_INIT_JS = """() => {
  window.__qaLcp = 0;
  window.__qaCls = 0;
  try {
    new PerformanceObserver((list) => {
      const entries = list.getEntries();
      const last = entries[entries.length - 1];
      if (last) window.__qaLcp = last.startTime;
    }).observe({ type: 'largest-contentful-paint', buffered: true });
  } catch (e) {}
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        if (!e.hadRecentInput) window.__qaCls += e.value;
      }
    }).observe({ type: 'layout-shift', buffered: true });
  } catch (e) {}
}"""


def run_performance_tests(browser: Any) -> list[CheckResult]:
    results: list[CheckResult] = []
    ctx = browser.new_context(viewport={"width": 1440, "height": 900})
    ctx.add_init_script(VITALS_INIT_JS)
    page = ctx.new_page()

    # PERF-001: Public API endpoint latency (3 runs each, averaged)
    t0 = time.perf_counter()
    public_eps = ["/health", "/servicos", "/remap-services", "/pacotes"]
    api_timings: dict[str, Any] = {}
    slow_eps = []
    for ep in public_eps:
        samples = []
        status = 0
        for _ in range(3):
            s0 = time.perf_counter()
            r = requests.get(f"{API_BASE_URL}{ep}", timeout=10)
            status = r.status_code
            samples.append(int((time.perf_counter() - s0) * 1000))
        avg_ms = round(sum(samples) / len(samples), 1)
        api_timings[ep] = {"status": status, "avg_ms": avg_ms, "samples_ms": samples}
        if status != 200 or avg_ms > 1000:
            slow_eps.append(f"{ep} ({status}, {avg_ms}ms)")
    results.append(
        CheckResult(
            id="PERF-001",
            category="Desempenho",
            feature="Latência da API pública (3 execuções/endpoint)",
            scenario=f"Medir tempo médio de resposta de {', '.join(public_eps)}",
            expected="HTTP 200 e tempo médio < 1000ms (incluindo banco na VPS via túnel SSH)",
            status="PASSOU" if not slow_eps else "FALHOU",
            actual=f"Médias: " + ", ".join(f"{k}={v['avg_ms']}ms" for k, v in api_timings.items()),
            duration_ms=int((time.perf_counter() - t0) * 1000),
            metrics={"api_timings": api_timings},
        )
    )

    # PERF-002: Authenticated page Web Vitals (Lab - Dev server)
    if not authenticate_page(page):
        results.append(
            CheckResult(
                id="PERF-002",
                category="Desempenho",
                feature="Web Vitals de páginas autenticadas",
                scenario="Medir TTFB, FCP, LCP, CLS e transferência em /dashboard, /catalogo/presencial e /pontos/comprar",
                expected="CLS <= 0.1 e carregamento estável",
                status="BLOQUEADO",
                actual="Não foi possível autenticar via Clerk ticket",
            )
        )
        ctx.close()
        return results

    jwt = get_clerk_jwt_from_page(page)
    headers = {"Authorization": f"Bearer {jwt}"} if jwt else {}

    # Authenticated API latency
    t0 = time.perf_counter()
    auth_eps = ["/me", "/me/saldo", "/me/cars", "/me/notifications"]
    auth_timings: dict[str, Any] = {}
    for ep in auth_eps:
        s0 = time.perf_counter()
        r = requests.get(f"{API_BASE_URL}{ep}", headers=headers, timeout=10)
        auth_timings[ep] = {"status": r.status_code, "ms": int((time.perf_counter() - s0) * 1000)}
    results.append(
        CheckResult(
            id="PERF-002",
            category="Desempenho",
            feature="Latência da API autenticada",
            scenario=f"Medir tempo de resposta de {', '.join(auth_eps)}",
            expected="HTTP 200 e latência aceitável",
            status="PASSOU" if all(v["status"] == 200 for v in auth_timings.values()) else "FALHOU",
            actual=", ".join(f"{k}={v['status']} ({v['ms']}ms)" for k, v in auth_timings.items()),
            duration_ms=int((time.perf_counter() - t0) * 1000),
            metrics={"auth_api_timings": auth_timings},
        )
    )

    # Page Web Vitals (warm load after initial compile)
    t0 = time.perf_counter()
    routes = ["/dashboard", "/catalogo/presencial", "/pontos/comprar"]
    page_metrics: dict[str, Any] = {}
    cls_bad = []
    for r in routes:
        # Warm once, then measure
        page.goto(f"{WEB_BASE_URL}{r}", wait_until="load", timeout=25000)
        wait_settled(page)
        page.goto(f"{WEB_BASE_URL}{r}", wait_until="load", timeout=25000)
        wait_settled(page)
        m = page.evaluate(PERF_METRICS_JS)
        page_metrics[r] = m
        if m.get("cls") is not None and m["cls"] > 0.1:
            cls_bad.append(f"{r} CLS={m['cls']}")

    results.append(
        CheckResult(
            id="PERF-003",
            category="Desempenho",
            feature="Web Vitals sintéticos (ambiente dev aquecido)",
            scenario=f"Coletar TTFB, FCP, LCP, CLS e transferência em {', '.join(routes)}",
            expected="CLS <= 0.1 e ausência de travamento severo (nota: ambiente next dev)",
            status="PASSOU" if not cls_bad else "FALHOU",
            actual=" | ".join(
                f"{r}: TTFB={m['ttfb_ms']}ms, FCP={m['fcp_ms']}ms, LCP={m['lcp_ms']}ms, CLS={m['cls']}, {m['total_transfer_kb']}KB"
                for r, m in page_metrics.items()
            ),
            duration_ms=int((time.perf_counter() - t0) * 1000),
            metrics={"pages": page_metrics},
        )
    )

    ctx.close()
    return results

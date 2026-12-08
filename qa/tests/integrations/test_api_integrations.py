"""API Contract & Frontend Error-Resilience (Network Interception) QA tests."""
from __future__ import annotations

import time
from typing import Any

import requests

from fixtures.config import (
    API_BASE_URL,
    WEB_BASE_URL,
    CheckResult,
    PageTelemetry,
    authenticate_page,
    save_screenshot,
    wait_settled,
)


def run_integration_tests(browser: Any) -> list[CheckResult]:
    results: list[CheckResult] = []

    # INT-001: Real API contract & uniform error shape { error: { code, message } }
    t0 = time.perf_counter()
    r_404 = requests.get(f"{API_BASE_URL}/servicos/00000000-0000-0000-0000-000000000000", timeout=10)
    r_401 = requests.get(f"{API_BASE_URL}/me", timeout=10)
    r_cors = requests.options(
        f"{API_BASE_URL}/servicos",
        headers={"Origin": WEB_BASE_URL, "Access-Control-Request-Method": "GET"},
        timeout=10,
    )
    err404_ok = r_404.status_code in (400, 404) and isinstance(r_404.json().get("error"), dict)
    err401_ok = r_401.status_code == 401 and isinstance(r_401.json().get("error"), dict)
    cors_ok = r_cors.status_code in (200, 204)
    results.append(
        CheckResult(
            id="INT-001",
            category="Integrações e APIs",
            feature="Contrato uniforme de erros e CORS da API",
            scenario="Verificar formato { error: { code, message } } em 401/404 e preflight CORS",
            expected="Respostas de erro estruturadas e preflight CORS permitido para localhost:3010",
            status="PASSOU" if (err404_ok and err401_ok and cors_ok) else "FALHOU",
            actual=f"404_contract={err404_ok} (HTTP {r_404.status_code}), 401_contract={err401_ok} (HTTP {r_401.status_code}), cors_preflight={r_cors.status_code}",
            duration_ms=int((time.perf_counter() - t0) * 1000),
        )
    )

    # INT-002: Simulated API failures (500, 429, offline) via Playwright route interception
    ctx = browser.new_context(viewport={"width": 1440, "height": 900})
    page = ctx.new_page()
    tel = PageTelemetry()
    tel.attach(page)
    t0 = time.perf_counter()
    if not authenticate_page(page):
        results.append(
            CheckResult(
                id="INT-002",
                category="Integrações e APIs",
                feature="Resiliência da UI a falhas de API (simulado)",
                scenario="Simular HTTP 500 e 429 nas chamadas client-side da API",
                expected="UI não quebra com tela branca nem lança exceção não tratada",
                status="BLOQUEADO",
                actual="Não foi possível autenticar via Clerk ticket",
            )
        )
        ctx.close()
        return results

    # Intercept client-side calls to API with 500
    def fail_500(route: Any) -> None:
        route.fulfill(
            status=500,
            content_type="application/json",
            body='{"error":{"code":"INTERNAL_ERROR","message":"Erro simulado QA 500"}}',
        )

    page.route(f"{API_BASE_URL}/**", fail_500)
    page.goto(f"{WEB_BASE_URL}/garagem", wait_until="domcontentloaded", timeout=20000)
    wait_settled(page)
    shot_500 = save_screenshot(page, "int_02_simulated_500_garagem")
    body_500 = (page.inner_text("body") or "").strip()
    crashed_500 = len(body_500) < 20 or len(tel.page_errors) > 0
    page.unroute(f"{API_BASE_URL}/**")

    # Intercept with network abort (offline)
    page.route(f"{API_BASE_URL}/**", lambda route: route.abort("failed"))
    page.goto(f"{WEB_BASE_URL}/catalogo/presencial", wait_until="domcontentloaded", timeout=20000)
    wait_settled(page)
    body_off = (page.inner_text("body") or "").strip()
    crashed_off = len(body_off) < 20
    page.unroute(f"{API_BASE_URL}/**")

    results.append(
        CheckResult(
            id="INT-002",
            category="Integrações e APIs",
            feature="Resiliência da UI a HTTP 500 e falha de rede (simulado)",
            scenario="Interceptar chamadas client-side à API com 500 e abort de rede",
            expected="Interface permanece funcional sem tela branca nem unhandled pageerror",
            status="PASSOU" if (not crashed_500 and not crashed_off) else "FALHOU",
            actual=f"crashed_500={crashed_500} (body_len={len(body_500)}), crashed_offline={crashed_off} (body_len={len(body_off)}), page_errors={len(tel.page_errors)}",
            duration_ms=int((time.perf_counter() - t0) * 1000),
            evidence=[shot_500],
        )
    )

    ctx.close()
    return results

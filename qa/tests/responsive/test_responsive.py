"""Responsiveness QA tests across all 10 required viewports (320x568 to 2560x1080)."""
from __future__ import annotations

import time
from typing import Any

from fixtures.config import (
    RESPONSIVE_VIEWPORTS,
    WEB_BASE_URL,
    CheckResult,
    authenticate_page,
    save_screenshot,
    wait_settled,
)


OVERFLOW_CHECK_JS = """() => {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const docScrollW = document.documentElement.scrollWidth;
  const bodyScrollW = document.body ? document.body.scrollWidth : 0;
  const overflowPx = Math.max(docScrollW, bodyScrollW) - vw;

  const clipped = [];
  const smallTouch = [];
  const els = document.querySelectorAll('button, a, input, select, textarea');
  for (const el of els) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    const style = window.getComputedStyle(el);
    if (style.visibility === 'hidden' || style.display === 'none') continue;
    if (r.right > vw + 4) {
      clipped.push({
        tag: el.tagName.toLowerCase(),
        text: (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 30),
        right: Math.round(r.right),
        vw
      });
    }
    if (vw <= 430 && (r.width < 24 || r.height < 24)) {
      smallTouch.push({
        tag: el.tagName.toLowerCase(),
        text: (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 24),
        w: Math.round(r.width),
        h: Math.round(r.height)
      });
    }
  }
  return {
    vw,
    vh,
    overflowPx: Math.round(overflowPx),
    clippedCount: clipped.length,
    clippedSample: clipped.slice(0, 5),
    smallTouchCount: smallTouch.length,
    smallTouchSample: smallTouch.slice(0, 5)
  };
}"""


def run_responsive_tests(browser: Any) -> list[CheckResult]:
    results: list[CheckResult] = []
    ctx = browser.new_context(viewport={"width": 1440, "height": 900})
    page = ctx.new_page()

    # Check /sign-in unauthenticated across all 10 viewports
    t0 = time.perf_counter()
    signin_issues = []
    signin_shots = []
    page.goto(f"{WEB_BASE_URL}/sign-in", wait_until="domcontentloaded", timeout=25000)
    wait_settled(page, timeout=10000)
    for name, w, h in RESPONSIVE_VIEWPORTS:
        page.set_viewport_size({"width": w, "height": h})
        page.wait_for_timeout(250)
        m = page.evaluate(OVERFLOW_CHECK_JS)
        if m["overflowPx"] > 2 or m["clippedCount"] > 0:
            signin_issues.append(f"{name} ({w}x{h}): overflow={m['overflowPx']}px, clipped={m['clippedCount']}")
            if len(signin_shots) < 3:
                signin_shots.append(save_screenshot(page, f"resp_signin_{name}_{w}x{h}", full_page=False))
    results.append(
        CheckResult(
            id="RESP-001",
            category="Responsividade",
            feature="Tela de Login (/sign-in) em 10 resoluções",
            scenario="Testar /sign-in de 320x568 até 2560x1080 verificando overflow horizontal e cortes",
            expected="Sem overflow horizontal (>2px) ou elementos interativos cortados",
            status="PASSOU" if not signin_issues else "FALHOU",
            actual="Sem problemas de overflow/corte nas 10 resoluções" if not signin_issues else "; ".join(signin_issues),
            duration_ms=int((time.perf_counter() - t0) * 1000),
            evidence=signin_shots,
        )
    )

    # Authenticate and test main customer routes across all 10 viewports
    if not authenticate_page(page):
        results.append(
            CheckResult(
                id="RESP-002",
                category="Responsividade",
                feature="Rotas autenticadas em 10 resoluções",
                scenario="Testar /dashboard, /catalogo/presencial, /pontos/comprar e /perfil",
                expected="Sem overflow horizontal ou cortes",
                status="BLOQUEADO",
                actual="Não foi possível autenticar via Clerk ticket",
            )
        )
        ctx.close()
        return results

    routes_to_test = [
        ("RESP-002", "/dashboard", "Dashboard"),
        ("RESP-003", "/catalogo/presencial", "Catálogo Presencial"),
        ("RESP-004", "/pontos/comprar", "Comprar Pontos"),
        ("RESP-005", "/perfil", "Perfil"),
    ]

    for cid, route, label in routes_to_test:
        t0 = time.perf_counter()
        issues = []
        touch_warnings = []
        shots = []
        per_vp: dict[str, Any] = {}
        page.goto(f"{WEB_BASE_URL}{route}", wait_until="domcontentloaded", timeout=25000)
        wait_settled(page)
        for name, w, h in RESPONSIVE_VIEWPORTS:
            page.set_viewport_size({"width": w, "height": h})
            page.wait_for_timeout(250)
            m = page.evaluate(OVERFLOW_CHECK_JS)
            per_vp[f"{w}x{h}"] = {"overflowPx": m["overflowPx"], "clipped": m["clippedCount"], "smallTouch": m["smallTouchCount"]}
            if m["overflowPx"] > 2 or m["clippedCount"] > 0:
                issues.append(f"{name} ({w}x{h}): overflow={m['overflowPx']}px, clipped={m['clippedCount']}")
                if len(shots) < 3:
                    shots.append(save_screenshot(page, f"resp_{cid.lower()}_{name}_{w}x{h}", full_page=False))
            if m["smallTouchCount"] > 0:
                touch_warnings.append(f"{w}x{h}: {m['smallTouchCount']} alvos <24px")
        if not shots:
            page.set_viewport_size({"width": 375, "height": 812})
            page.wait_for_timeout(200)
            shots.append(save_screenshot(page, f"resp_{cid.lower()}_mobile_375x812", full_page=False))

        results.append(
            CheckResult(
                id=cid,
                category="Responsividade",
                feature=f"{label} ({route}) em 10 resoluções",
                scenario=f"Validar {route} de 320x568 até 2560x1080",
                expected="Zero overflow horizontal (>2px) e zero elementos interativos cortados",
                status="PASSOU" if not issues else "FALHOU",
                actual=(
                    f"OK nas 10 resoluções" + (f" (avisos toque: {', '.join(touch_warnings[:3])})" if touch_warnings else "")
                    if not issues
                    else f"Problemas: {'; '.join(issues)}"
                ),
                duration_ms=int((time.perf_counter() - t0) * 1000),
                evidence=shots,
                metrics={"viewports": per_vp},
            )
        )

    ctx.close()
    return results

"""Exploratory, Edge-Cases & Runtime Error Audit QA tests."""
from __future__ import annotations

import time
from typing import Any

from fixtures.config import (
    WEB_BASE_URL,
    CheckResult,
    PageTelemetry,
    authenticate_page,
    save_screenshot,
    wait_settled,
)


def run_exploratory_tests(browser: Any) -> list[CheckResult]:
    results: list[CheckResult] = []
    ctx = browser.new_context(viewport={"width": 1440, "height": 900})
    page = ctx.new_page()
    tel = PageTelemetry()
    tel.attach(page)

    if not authenticate_page(page):
        results.append(
            CheckResult(
                id="EXP-001",
                category="Exploratório e Edge Cases",
                feature="Navegação rápida, XSS/caracteres especiais e erros de console",
                scenario="Executar interações rápidas e inputs extremos",
                expected="Zero exceções JS não tratadas e nenhuma execução de script injetado",
                status="BLOQUEADO",
                actual="Não foi possível autenticar via Clerk ticket",
            )
        )
        ctx.close()
        return results

    # EXP-001: Rapid route switching + special chars / XSS string in search input if present
    t0 = time.perf_counter()
    xss_alert_triggered = False

    def on_dialog(dialog: Any) -> None:
        nonlocal xss_alert_triggered
        xss_alert_triggered = True
        dialog.dismiss()

    page.on("dialog", on_dialog)

    rapid_routes = [
        "/dashboard",
        "/catalogo/presencial",
        "/catalogo/arquivo",
        "/pontos/comprar",
        "/garagem",
        "/pedidos",
        "/historico",
        "/perfil",
        "/dashboard",
    ]
    for r in rapid_routes:
        page.goto(f"{WEB_BASE_URL}{r}", wait_until="domcontentloaded", timeout=20000)
        page.wait_for_timeout(150)
    wait_settled(page)

    # Try injecting special characters + emojis + XSS string into any search/text input on /catalogo/presencial
    page.goto(f"{WEB_BASE_URL}/catalogo/presencial", wait_until="domcontentloaded", timeout=20000)
    wait_settled(page)
    search_input = page.locator("input[type='search'], input[placeholder*='Busc' i], input[placeholder*='Pesq' i], input[type='text']").first
    input_tested = False
    if search_input.count() > 0 and search_input.is_visible():
        payload = "<img src=x onerror=alert('xss')> 🚗💨 çãõé!@#$%"
        search_input.fill(payload)
        page.wait_for_timeout(400)
        input_tested = True
        save_screenshot(page, "exp_01_search_special_chars")

    # Check if any critical console errors / hydration errors occurred
    hydration_errors = [
        e for e in tel.console_errors if "hydrat" in e.lower() or "did not match" in e.lower()
    ]
    ok = (not xss_alert_triggered) and (len(tel.page_errors) == 0) and (len(hydration_errors) == 0)
    results.append(
        CheckResult(
            id="EXP-001",
            category="Exploratório e Edge Cases",
            feature="Alternância rápida de rotas, caracteres especiais/XSS e hidratação",
            scenario="Alternar rapidamente entre 9 rotas, testar caracteres especiais/XSS em busca e monitorar console/pageerror",
            expected="Sem alerta XSS, sem pageerror e sem erros de hidratação React",
            status="PASSOU" if ok else "FALHOU",
            actual=(
                f"xss_triggered={xss_alert_triggered}, input_tested={input_tested}, "
                f"page_errors={len(tel.page_errors)}, hydration_errors={len(hydration_errors)}, "
                f"console_errors={len(tel.console_errors)}, http_errors={len(tel.http_errors)}"
            ),
            duration_ms=int((time.perf_counter() - t0) * 1000),
            metrics={
                "page_errors": tel.page_errors[:5],
                "hydration_errors": hydration_errors[:5],
                "console_errors": tel.console_errors[:10],
                "http_errors": tel.http_errors[:10],
            },
        )
    )

    ctx.close()
    return results

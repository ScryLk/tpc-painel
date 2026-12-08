"""Authentication & Clerk UI QA tests."""
from __future__ import annotations

import time
from typing import Any

from fixtures.config import (
    WEB_BASE_URL,
    CheckResult,
    PageTelemetry,
    authenticate_page,
    get_clerk_jwt_from_page,
    save_screenshot,
    wait_settled,
)


def run_auth_tests(browser: Any) -> list[CheckResult]:
    results: list[CheckResult] = []

    # AUTH-001: Sign-in page renders Clerk form properly
    ctx = browser.new_context(viewport={"width": 1440, "height": 900})
    page = ctx.new_page()
    tel = PageTelemetry()
    tel.attach(page)
    t0 = time.perf_counter()
    try:
        page.goto(f"{WEB_BASE_URL}/sign-in", wait_until="domcontentloaded", timeout=25000)
        wait_settled(page)
        page.wait_for_selector("input", timeout=15000)
        shot = save_screenshot(page, "auth_01_sign_in")
        inputs = page.locator("input").count()
        buttons = page.locator("button").count()
        results.append(
            CheckResult(
                id="AUTH-001",
                category="Autenticação",
                feature="Tela de Login (/sign-in)",
                scenario="Carregar tela de login com Clerk UI em pt-BR",
                expected="Renderizar formulário de login sem erros de console/JS",
                status="PASSOU" if inputs > 0 and buttons > 0 and not tel.page_errors else "FALHOU",
                actual=f"inputs={inputs}, buttons={buttons}, page_errors={len(tel.page_errors)}, console_errors={len(tel.console_errors)}",
                duration_ms=int((time.perf_counter() - t0) * 1000),
                evidence=[shot],
            )
        )
    except Exception as exc:
        results.append(
            CheckResult(
                id="AUTH-001",
                category="Autenticação",
                feature="Tela de Login (/sign-in)",
                scenario="Carregar tela de login",
                expected="Renderizar formulário de login",
                status="FALHOU",
                actual=f"Exceção: {exc}",
                duration_ms=int((time.perf_counter() - t0) * 1000),
            )
        )

    # AUTH-002: Invalid login shows validation feedback
    t0 = time.perf_counter()
    try:
        email_input = page.locator("input[name='identifier'], input[type='email'], input[type='text']").first
        email_input.fill("invalido-nao-existe-qa@exemplo.invalid")
        submit_btn = page.locator("button.cl-formButtonPrimary:visible, button[type='submit']:visible").first
        submit_btn.click(timeout=10000)
        page.wait_for_timeout(2000)
        shot = save_screenshot(page, "auth_02_sign_in_invalid")
        still_on_signin = "/sign-in" in page.url
        body_txt = (page.inner_text("body") or "").lower()
        has_feedback = any(w in body_txt for w in ["não", "encontr", "inválid", "couldn't", "invalid", "error", "verifique"])
        results.append(
            CheckResult(
                id="AUTH-002",
                category="Autenticação",
                feature="Login inválido",
                scenario="Submeter e-mail inexistente no /sign-in",
                expected="Bloquear acesso e exibir mensagem de erro clara",
                status="PASSOU" if still_on_signin and has_feedback else "FALHOU",
                actual=f"still_on_signin={still_on_signin}, feedback_detectado={has_feedback}",
                duration_ms=int((time.perf_counter() - t0) * 1000),
                evidence=[shot],
            )
        )
    except Exception as exc:
        results.append(
            CheckResult(
                id="AUTH-002",
                category="Autenticação",
                feature="Login inválido",
                scenario="Submeter e-mail inexistente no /sign-in",
                expected="Exibir mensagem de erro clara",
                status="FALHOU",
                actual=f"Exceção: {exc}",
                duration_ms=int((time.perf_counter() - t0) * 1000),
            )
        )

    # AUTH-003: Sign-up page renders properly
    t0 = time.perf_counter()
    try:
        page.goto(f"{WEB_BASE_URL}/sign-up", wait_until="domcontentloaded", timeout=25000)
        wait_settled(page)
        page.wait_for_selector("input", timeout=15000)
        shot = save_screenshot(page, "auth_03_sign_up")
        inputs = page.locator("input").count()
        results.append(
            CheckResult(
                id="AUTH-003",
                category="Autenticação",
                feature="Tela de Cadastro (/sign-up)",
                scenario="Carregar tela de cadastro Clerk",
                expected="Renderizar campos de cadastro sem erros",
                status="PASSOU" if inputs > 0 and not tel.page_errors else "FALHOU",
                actual=f"inputs={inputs}, page_errors={len(tel.page_errors)}",
                duration_ms=int((time.perf_counter() - t0) * 1000),
                evidence=[shot],
            )
        )
    except Exception as exc:
        results.append(
            CheckResult(
                id="AUTH-003",
                category="Autenticação",
                feature="Tela de Cadastro (/sign-up)",
                scenario="Carregar tela de cadastro",
                expected="Renderizar campos de cadastro",
                status="FALHOU",
                actual=f"Exceção: {exc}",
                duration_ms=int((time.perf_counter() - t0) * 1000),
            )
        )
    ctx.close()

    # AUTH-004: Valid login via Clerk sign-in ticket + session persistence after reload + JWT retrieval
    auth_ctx = browser.new_context(viewport={"width": 1440, "height": 900})
    auth_page = auth_ctx.new_page()
    t0 = time.perf_counter()
    ok_login = authenticate_page(auth_page)
    jwt = get_clerk_jwt_from_page(auth_page) if ok_login else None
    auth_page.reload(wait_until="domcontentloaded")
    wait_settled(auth_page)
    persisted = "/dashboard" in auth_page.url
    shot = save_screenshot(auth_page, "auth_04_logged_in_dashboard")
    results.append(
        CheckResult(
            id="AUTH-004",
            category="Autenticação",
            feature="Login válido e persistência de sessão",
            scenario="Autenticar com usuário autorizado de desenvolvimento e recarregar /dashboard",
            expected="Redirecionar para /dashboard, emitir JWT válido e manter sessão após reload",
            status="PASSOU" if (ok_login and persisted and bool(jwt)) else "FALHOU",
            actual=f"logged_in={ok_login}, persisted_after_reload={persisted}, jwt_present={bool(jwt)}, url={auth_page.url}",
            duration_ms=int((time.perf_counter() - t0) * 1000),
            evidence=[shot],
        )
    )
    auth_ctx.close()
    return results

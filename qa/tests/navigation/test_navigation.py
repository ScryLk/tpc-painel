"""Navigation & Routing QA tests (unauthenticated and authenticated)."""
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


def run_navigation_tests(browser: Any) -> list[CheckResult]:
    results: list[CheckResult] = []

    # 1. Unauthenticated / -> redirects to /sign-in
    ctx = browser.new_context(viewport={"width": 1440, "height": 900})
    page = ctx.new_page()
    tel = PageTelemetry()
    tel.attach(page)
    t0 = time.perf_counter()
    try:
        page.goto(f"{WEB_BASE_URL}/", wait_until="domcontentloaded", timeout=25000)
        wait_settled(page)
        shot = save_screenshot(page, "nav_01_root_unauth")
        ok = "/sign-in" in page.url
        results.append(
            CheckResult(
                id="NAV-001",
                category="Navegação",
                feature="Redirecionamento raiz (deslogado)",
                scenario="Acessar / sem sessão ativa",
                expected="Redirecionar para /sign-in sem erro de runtime",
                status="PASSOU" if ok and not tel.page_errors else "FALHOU",
                actual=f"URL final: {page.url}; page_errors={len(tel.page_errors)}; console_errors={len(tel.console_errors)}",
                duration_ms=int((time.perf_counter() - t0) * 1000),
                evidence=[shot],
                metrics={"telemetry": tel.snapshot()},
            )
        )
    except Exception as exc:
        results.append(
            CheckResult(
                id="NAV-001",
                category="Navegação",
                feature="Redirecionamento raiz (deslogado)",
                scenario="Acessar / sem sessão ativa",
                expected="Redirecionar para /sign-in",
                status="FALHOU",
                actual=f"Exceção: {exc}",
                duration_ms=int((time.perf_counter() - t0) * 1000),
            )
        )

    # 2. Public legal pages (/legal/termos and /legal/privacidade) when unauthenticated
    for idx, (slug, label) in enumerate(
        [("/legal/termos", "Termos de Uso"), ("/legal/privacidade", "Política de Privacidade")], start=2
    ):
        t0 = time.perf_counter()
        try:
            page.goto(f"{WEB_BASE_URL}{slug}", wait_until="domcontentloaded", timeout=20000)
            wait_settled(page)
            shot = save_screenshot(page, f"nav_0{idx}_unauth_{slug.strip('/').replace('/', '_')}")
            accessible_publicly = slug in page.url and "/sign-in" not in page.url
            results.append(
                CheckResult(
                    id=f"NAV-00{idx}",
                    category="Navegação",
                    feature=f"Acesso público a {label}",
                    scenario=f"Acessar {slug} sem autenticação (LGPD / cadastro)",
                    expected=f"Renderizar {slug} publicamente sem exigir login",
                    status="PASSOU" if accessible_publicly else "FALHOU",
                    actual=f"URL final: {page.url} ({'acessível' if accessible_publicly else 'bloqueada por middleware auth.protect()'})",
                    duration_ms=int((time.perf_counter() - t0) * 1000),
                    evidence=[shot],
                )
            )
        except Exception as exc:
            results.append(
                CheckResult(
                    id=f"NAV-00{idx}",
                    category="Navegação",
                    feature=f"Acesso público a {label}",
                    scenario=f"Acessar {slug} sem autenticação",
                    expected=f"Renderizar {slug} publicamente",
                    status="FALHOU",
                    actual=f"Exceção: {exc}",
                    duration_ms=int((time.perf_counter() - t0) * 1000),
                )
            )

    # 3. Private routes redirect unauthenticated user to /sign-in
    private_samples = ["/dashboard", "/catalogo/presencial", "/garagem", "/pontos/comprar", "/perfil", "/admin"]
    t0 = time.perf_counter()
    blocked_properly = []
    leaked = []
    for route in private_samples:
        page.goto(f"{WEB_BASE_URL}{route}", wait_until="domcontentloaded", timeout=20000)
        wait_settled(page, timeout=8000)
        if "/sign-in" in page.url or "clerk" in page.url:
            blocked_properly.append(route)
        else:
            leaked.append((route, page.url))
    results.append(
        CheckResult(
            id="NAV-004",
            category="Navegação",
            feature="Proteção de rotas privadas",
            scenario=f"Acessar rotas privadas sem login ({', '.join(private_samples)})",
            expected="Todas devem redirecionar para /sign-in",
            status="PASSOU" if not leaked else "FALHOU",
            actual=f"Redirecionadas: {len(blocked_properly)}/{len(private_samples)}; vazadas: {leaked}",
            duration_ms=int((time.perf_counter() - t0) * 1000),
        )
    )
    ctx.close()

    # 4. Authenticated navigation across all customer routes + 404 + back/forward + refresh + query params
    auth_ctx = browser.new_context(viewport={"width": 1440, "height": 900})
    auth_page = auth_ctx.new_page()
    auth_tel = PageTelemetry()
    auth_tel.attach(auth_page)
    t0 = time.perf_counter()
    logged_in = authenticate_page(auth_page)
    if not logged_in:
        results.append(
            CheckResult(
                id="NAV-005",
                category="Navegação",
                feature="Navegação autenticada completa",
                scenario="Percorrer todas as rotas do cliente autenticado",
                expected="Renderizar todas as rotas sem 404/500 ou erro JS",
                status="BLOQUEADO",
                actual=f"Não foi possível autenticar via Clerk ticket (URL: {auth_page.url})",
                duration_ms=int((time.perf_counter() - t0) * 1000),
            )
        )
        auth_ctx.close()
        return results

    customer_routes = [
        "/dashboard",
        "/catalogo",
        "/catalogo/presencial",
        "/catalogo/arquivo",
        "/garagem",
        "/garagem/adicionar",
        "/pontos/comprar",
        "/pedidos",
        "/historico",
        "/perfil",
        "/legal/termos",
        "/legal/privacidade",
    ]
    route_statuses: dict[str, Any] = {}
    failed_routes: list[str] = []
    evidence: list[str] = []

    for r in customer_routes:
        resp = auth_page.goto(f"{WEB_BASE_URL}{r}", wait_until="domcontentloaded", timeout=25000)
        wait_settled(auth_page)
        status_code = resp.status if resp else 0
        body_len = len((auth_page.inner_text("body") or "").strip())
        route_statuses[r] = {"status": status_code, "final_url": auth_page.url, "text_len": body_len}
        if status_code >= 400 or body_len < 20 or "/sign-in" in auth_page.url:
            failed_routes.append(f"{r} -> {status_code} ({auth_page.url})")
        if r in ("/dashboard", "/catalogo/presencial", "/catalogo/arquivo", "/garagem", "/pontos/comprar", "/perfil"):
            evidence.append(save_screenshot(auth_page, f"nav_auth_{r.strip('/').replace('/', '_')}"))

    results.append(
        CheckResult(
            id="NAV-005",
            category="Navegação",
            feature="Navegação em todas as rotas do cliente",
            scenario=f"Acessar {len(customer_routes)} rotas autenticadas diretamente por URL",
            expected="HTTP < 400, conteúdo renderizado e sem erros JS não tratados",
            status="PASSOU" if not failed_routes and not auth_tel.page_errors else "FALHOU",
            actual=f"OK: {len(customer_routes)-len(failed_routes)}/{len(customer_routes)}; falhas: {failed_routes}; page_errors: {len(auth_tel.page_errors)}",
            duration_ms=int((time.perf_counter() - t0) * 1000),
            evidence=evidence,
            metrics={"routes": route_statuses, "console_errors": auth_tel.console_errors[:10]},
        )
    )

    # 5. Non-existent route (404 page)
    t0 = time.perf_counter()
    resp_404 = auth_page.goto(f"{WEB_BASE_URL}/rota-que-nao-existe-qa-404", wait_until="domcontentloaded", timeout=20000)
    wait_settled(auth_page)
    shot_404 = save_screenshot(auth_page, "nav_06_404_page")
    code_404 = resp_404.status if resp_404 else 0
    txt_404 = (auth_page.inner_text("body") or "").lower()
    has_404_ui = "404" in txt_404 or "não encontrada" in txt_404 or "voltar" in txt_404
    results.append(
        CheckResult(
            id="NAV-006",
            category="Navegação",
            feature="Página 404 (rota inexistente)",
            scenario="Acessar /rota-que-nao-existe-qa-404",
            expected="Retornar HTTP 404 com página amigável e link de retorno",
            status="PASSOU" if code_404 == 404 and has_404_ui else "FALHOU",
            actual=f"HTTP {code_404}, UI amigável={has_404_ui}",
            duration_ms=int((time.perf_counter() - t0) * 1000),
            evidence=[shot_404],
        )
    )

    # 6. Back / Forward / Reload / Query param preservation
    t0 = time.perf_counter()
    auth_page.goto(f"{WEB_BASE_URL}/catalogo/presencial?q=stage&qa=1", wait_until="domcontentloaded", timeout=20000)
    wait_settled(auth_page)
    url_with_param = auth_page.url
    auth_page.goto(f"{WEB_BASE_URL}/pontos/comprar", wait_until="domcontentloaded", timeout=20000)
    wait_settled(auth_page)
    auth_page.go_back(wait_until="domcontentloaded")
    wait_settled(auth_page)
    back_url = auth_page.url
    auth_page.go_forward(wait_until="domcontentloaded")
    wait_settled(auth_page)
    fwd_url = auth_page.url
    auth_page.reload(wait_until="domcontentloaded")
    wait_settled(auth_page)
    reload_url = auth_page.url
    ok_history = ("q=stage" in url_with_param) and ("catalogo/presencial" in back_url) and ("pontos/comprar" in fwd_url) and ("pontos/comprar" in reload_url)
    results.append(
        CheckResult(
            id="NAV-007",
            category="Navegação",
            feature="Histórico do navegador, reload e query params",
            scenario="Navegar com query params, avançar, voltar e recarregar página",
            expected="Preservar query params e manter estado coerente no histórico",
            status="PASSOU" if ok_history else "FALHOU",
            actual=f"param={url_with_param} | back={back_url} | fwd={fwd_url} | reload={reload_url}",
            duration_ms=int((time.perf_counter() - t0) * 1000),
        )
    )

    auth_ctx.close()
    return results

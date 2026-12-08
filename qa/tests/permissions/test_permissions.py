"""Security, Authorization & RBAC Permissions QA tests."""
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
    save_screenshot,
    wait_settled,
)


def run_permission_tests(browser: Any) -> list[CheckResult]:
    results: list[CheckResult] = []

    # PERM-001: Unauthenticated requests to protected API endpoints must return 401
    protected_endpoints = [
        ("GET", "/me"),
        ("GET", "/me/saldo"),
        ("GET", "/me/cars"),
        ("GET", "/me/notifications"),
        ("GET", "/me/solicitacoes"),
        ("GET", "/me/remap-orders"),
        ("GET", "/me/consents"),
        ("GET", "/admin/users"),
        ("GET", "/admin/leads"),
        ("GET", "/admin/packages"),
        ("GET", "/admin/marketing-campaigns"),
    ]
    t0 = time.perf_counter()
    failures = []
    for method, path in protected_endpoints:
        r = requests.request(method, f"{API_BASE_URL}{path}", timeout=10)
        if r.status_code != 401:
            failures.append(f"{method} {path} -> {r.status_code}")
    results.append(
        CheckResult(
            id="PERM-001",
            category="Segurança e Permissões",
            feature="Bloqueio de endpoints privados sem JWT",
            scenario=f"Chamar {len(protected_endpoints)} rotas protegidas sem header Authorization",
            expected="Retornar HTTP 401 em todas as rotas",
            status="PASSOU" if not failures else "FALHOU",
            actual=f"401 corretos: {len(protected_endpoints)-len(failures)}/{len(protected_endpoints)}; desvios: {failures}",
            duration_ms=int((time.perf_counter() - t0) * 1000),
        )
    )

    # PERM-002: Forged / malformed Bearer token must return 401
    t0 = time.perf_counter()
    r_bad = requests.get(
        f"{API_BASE_URL}/me",
        headers={"Authorization": "Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJmYWtlIn0.invalid"},
        timeout=10,
    )
    results.append(
        CheckResult(
            id="PERM-002",
            category="Segurança e Permissões",
            feature="Validação de JWT inválido",
            scenario="Enviar Bearer JWT forjado para GET /me",
            expected="Retornar HTTP 401 com código UNAUTHORIZED",
            status="PASSOU" if r_bad.status_code == 401 else "FALHOU",
            actual=f"HTTP {r_bad.status_code}: {r_bad.text[:160]}",
            duration_ms=int((time.perf_counter() - t0) * 1000),
        )
    )

    # PERM-003: POST /leads requires valid X-Lead-Token
    t0 = time.perf_counter()
    r_no_tok = requests.post(
        f"{API_BASE_URL}/leads",
        json={"name": "QA Probe", "email": "qa@example.com", "message": "Teste sem token"},
        timeout=10,
    )
    r_wrong_tok = requests.post(
        f"{API_BASE_URL}/leads",
        headers={"X-Lead-Token": "wrong-token-1234567890"},
        json={"name": "QA Probe", "email": "qa@example.com", "message": "Teste token invalido"},
        timeout=10,
    )
    ok_lead = r_no_tok.status_code == 401 and r_wrong_tok.status_code == 401
    results.append(
        CheckResult(
            id="PERM-003",
            category="Segurança e Permissões",
            feature="Proteção de ingestão de leads (X-Lead-Token)",
            scenario="Chamar POST /leads sem token e com token inválido",
            expected="Ambos retornarem HTTP 401",
            status="PASSOU" if ok_lead else "FALHOU",
            actual=f"sem_token={r_no_tok.status_code}, token_invalido={r_wrong_tok.status_code}",
            duration_ms=int((time.perf_counter() - t0) * 1000),
        )
    )

    # PERM-004 & PERM-005: Authenticated CUSTOMER cannot access /admin UI or /admin/* API
    ctx = browser.new_context(viewport={"width": 1440, "height": 900})
    page = ctx.new_page()
    t0 = time.perf_counter()
    if not authenticate_page(page):
        results.append(
            CheckResult(
                id="PERM-004",
                category="Segurança e Permissões",
                feature="Isolamento de perfil CUSTOMER vs ADMIN",
                scenario="Testar acesso de CUSTOMER a /admin UI e API",
                expected="UI redireciona para /dashboard e API retorna 403",
                status="BLOQUEADO",
                actual="Falha ao autenticar usuário de teste",
                duration_ms=int((time.perf_counter() - t0) * 1000),
            )
        )
        ctx.close()
        return results

    jwt = get_clerk_jwt_from_page(page)
    me_resp = requests.get(f"{API_BASE_URL}/me", headers={"Authorization": f"Bearer {jwt}"}, timeout=10)
    me_role = me_resp.json().get("role") if me_resp.status_code == 200 else "UNKNOWN"

    # UI check for /admin
    page.goto(f"{WEB_BASE_URL}/admin", wait_until="domcontentloaded", timeout=20000)
    wait_settled(page)
    shot = save_screenshot(page, "perm_04_admin_gate")
    if me_role == "CUSTOMER":
        ui_blocked = "/dashboard" in page.url and "/admin" not in page.url
        results.append(
            CheckResult(
                id="PERM-004",
                category="Segurança e Permissões",
                feature="Gate server-side do painel /admin (UI)",
                scenario="Usuário CUSTOMER tenta acessar /admin diretamente",
                expected="Redirecionar server-side para /dashboard sem exibir conteúdo admin",
                status="PASSOU" if ui_blocked else "FALHOU",
                actual=f"role={me_role}, URL final={page.url}",
                duration_ms=int((time.perf_counter() - t0) * 1000),
                evidence=[shot],
            )
        )
        # API check for /admin/*
        t1 = time.perf_counter()
        admin_api_paths = ["/admin/users", "/admin/leads", "/admin/packages", "/admin/services", "/admin/marketing-campaigns"]
        api_leaks = []
        for p in admin_api_paths:
            resp = requests.get(f"{API_BASE_URL}{p}", headers={"Authorization": f"Bearer {jwt}"}, timeout=10)
            if resp.status_code != 403:
                api_leaks.append(f"{p} -> {resp.status_code}")
        results.append(
            CheckResult(
                id="PERM-005",
                category="Segurança e Permissões",
                feature="Bloqueio RBAC na API /admin/* para CUSTOMER",
                scenario=f"Usuário CUSTOMER chama {len(admin_api_paths)} rotas /admin/* com JWT válido",
                expected="Backend deve retornar HTTP 403 Forbidden em todas",
                status="PASSOU" if not api_leaks else "FALHOU",
                actual=f"403 corretos: {len(admin_api_paths)-len(api_leaks)}/{len(admin_api_paths)}; desvios: {api_leaks}",
                duration_ms=int((time.perf_counter() - t1) * 1000),
            )
        )
    else:
        results.append(
            CheckResult(
                id="PERM-004",
                category="Segurança e Permissões",
                feature="Acesso ao painel /admin",
                scenario=f"Usuário autenticado ({me_role}) acessa /admin",
                expected="Permitir acesso a STAFF/ADMIN",
                status="PASSOU" if "/admin" in page.url else "FALHOU",
                actual=f"role={me_role}, URL final={page.url}",
                duration_ms=int((time.perf_counter() - t0) * 1000),
                evidence=[shot],
            )
        )

    ctx.close()
    return results

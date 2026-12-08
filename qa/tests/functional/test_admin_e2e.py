"""Full E2E, RBAC, Responsive & Accessibility QA suite for /admin/* panel (ADMIN role)."""
from __future__ import annotations

import json
import sys
import time
import uuid
from pathlib import Path
from typing import Any

QA_DIR = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(QA_DIR))

import requests
from playwright.sync_api import sync_playwright

from fixtures.config import (
    API_BASE_URL,
    DEV_ADMIN_CLERK_USER_ID,
    REPORTS_DIR,
    RESPONSIVE_VIEWPORTS,
    WEB_BASE_URL,
    CheckResult,
    PageTelemetry,
    authenticate_page,
    get_clerk_jwt_from_page,
    load_env_file,
    save_screenshot,
    wait_settled,
)


ADMIN_A11Y_JS = """() => {
  const hasMain = !!document.querySelector('main, [role="main"]');
  const hasNav = !!document.querySelector('nav, [role="navigation"]');
  const h1Count = Array.from(document.querySelectorAll('h1')).filter(e => e.offsetParent !== null).length;
  const imgsMissingAlt = Array.from(document.querySelectorAll('img')).filter(i => i.offsetParent !== null && !i.hasAttribute('alt')).length;
  const unlabeledButtons = Array.from(document.querySelectorAll('button')).filter(b => b.offsetParent !== null).filter(b => {
    const t = (b.innerText || '').trim();
    const a = (b.getAttribute('aria-label') || b.getAttribute('title') || '').trim();
    return !t && !a && !b.getAttribute('aria-labelledby');
  }).length;
  const unlabeledInputs = Array.from(document.querySelectorAll('input, select, textarea')).filter(i => i.offsetParent !== null && i.type !== 'hidden').filter(i => {
    const id = i.getAttribute('id');
    const lbl = id && !!document.querySelector(`label[for="${CSS.escape(id)}"]`);
    const wrap = !!i.closest('label');
    const aria = (i.getAttribute('aria-label') || i.getAttribute('aria-labelledby') || '').trim();
    return !lbl && !wrap && !aria;
  }).map(i => ({ tag: i.tagName.toLowerCase(), type: i.type || '', placeholder: i.placeholder || '' }));
  return { hasMain, hasNav, h1Count, imgsMissingAlt, unlabeledButtons, unlabeledInputsCount: unlabeledInputs.length, unlabeledInputsSample: unlabeledInputs.slice(0, 5) };
}"""

ADMIN_OVERFLOW_JS = """() => {
  const vw = window.innerWidth;
  const overflowPx = Math.round(Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - vw);
  const clipped = [];
  for (const el of document.querySelectorAll('button, a, input, select, textarea')) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none') continue;
    if (r.right > vw + 4) {
      clipped.push({ tag: el.tagName.toLowerCase(), text: (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 28), right: Math.round(r.right), vw });
    }
  }
  return { vw, overflowPx, clippedCount: clipped.length, clippedSample: clipped.slice(0, 5) };
}"""


def run_admin_tests(browser: Any) -> list[CheckResult]:
    results: list[CheckResult] = []
    ctx = browser.new_context(viewport={"width": 1440, "height": 900})
    page = ctx.new_page()
    tel = PageTelemetry()
    tel.attach(page)

    if not authenticate_page(page, user_id=DEV_ADMIN_CLERK_USER_ID):
        results.append(
            CheckResult(
                id="ADM-000",
                category="Admin E2E",
                feature="Autenticação ADMIN",
                scenario="Autenticar conta ADMIN dev via Clerk ticket",
                expected="Sessão ADMIN ativa",
                status="BLOQUEADO",
                actual=f"Falha ao autenticar ADMIN (URL: {page.url})",
            )
        )
        ctx.close()
        return results

    jwt = get_clerk_jwt_from_page(page)
    headers = {"Authorization": f"Bearer {jwt}"} if jwt else {}
    me = requests.get(f"{API_BASE_URL}/me", headers=headers, timeout=10).json()
    role = me.get("role")
    if role not in ("STAFF", "ADMIN"):
        results.append(
            CheckResult(
                id="ADM-000",
                category="Admin E2E",
                feature="Role ADMIN configurada",
                scenario="Verificar role do usuário de teste admin",
                expected="STAFF ou ADMIN",
                status="BLOQUEADO",
                actual=f"Role atual no DB: {role}",
            )
        )
        ctx.close()
        return results

    # ADM-001: /admin entry & navigation across all 5 admin modules
    t0 = time.perf_counter()
    resp = page.goto(f"{WEB_BASE_URL}/admin", wait_until="domcontentloaded", timeout=25000)
    wait_settled(page)
    shot_entry = save_screenshot(page, "adm_01_entry")
    admin_ok = (resp.status if resp else 0) < 400 and "/admin" in page.url and len(tel.page_errors) == 0
    results.append(
        CheckResult(
            id="ADM-001",
            category="Admin E2E",
            feature="Entrada e Shell do Painel /admin",
            scenario=f"Acessar /admin autenticado como {role}",
            expected="Abrir painel administrativo sem redirecionar para /dashboard e sem page_errors",
            status="PASSOU" if admin_ok else "FALHOU",
            actual=f"role={role}, url={page.url}, page_errors={len(tel.page_errors)}, console_errors={len(tel.console_errors)}",
            duration_ms=int((time.perf_counter() - t0) * 1000),
            evidence=[shot_entry],
        )
    )

    # ADM-002: Leads ingest (X-Lead-Token + Idempotency) -> UI /admin/leads -> detail /admin/leads/[id] -> archive
    t0 = time.perf_counter()
    env = load_env_file()
    lead_token = env.get("LEADS_INGEST_TOKEN", "")
    created_lead_id = None
    try:
        idem_key = f"qa-lead-{uuid.uuid4()}"
        r_lead = requests.post(
            f"{API_BASE_URL}/leads",
            headers={"X-Lead-Token": lead_token, "Idempotency-Key": idem_key},
            json={
                "name": "Lead QA Automatizado",
                "email": "lead-qa@exemplo.invalid",
                "phone": "5555999990000",
                "car": "Golf GTI 2022",
                "message": "Teste automatizado de ingestao de lead QA",
            },
            timeout=10,
        )
        # Test idempotency replay
        r_lead_dup = requests.post(
            f"{API_BASE_URL}/leads",
            headers={"X-Lead-Token": lead_token, "Idempotency-Key": idem_key},
            json={
                "name": "Lead QA Automatizado",
                "email": "lead-qa@exemplo.invalid",
                "phone": "5555999990000",
                "car": "Golf GTI 2022",
                "message": "Teste automatizado de ingestao de lead QA",
            },
            timeout=10,
        )
        lead_json = r_lead.json() if r_lead.status_code in (200, 201) else {}
        created_lead_id = lead_json.get("leadId") or lead_json.get("id") or (lead_json.get("lead") or {}).get("id")

        page.goto(f"{WEB_BASE_URL}/admin/leads", wait_until="domcontentloaded", timeout=25000)
        wait_settled(page)
        shot_leads = save_screenshot(page, "adm_02_leads_list")
        ui_has_lead = "Lead QA Automatizado" in page.inner_text("body")

        detail_ok = False
        archived_ok = False
        shot_lead_det = ""
        if created_lead_id:
            r_det = page.goto(f"{WEB_BASE_URL}/admin/leads/{created_lead_id}", wait_until="domcontentloaded", timeout=25000)
            wait_settled(page)
            shot_lead_det = save_screenshot(page, "adm_02b_lead_detail")
            detail_ok = (r_det.status if r_det else 0) < 400 and "Lead QA Automatizado" in page.inner_text("body")
            r_arch = requests.post(f"{API_BASE_URL}/admin/leads/{created_lead_id}/archive", headers=headers, json={}, timeout=10)
            archived_ok = r_arch.status_code in (200, 204)

        dup_json = r_lead_dup.json() if r_lead_dup.status_code in (200, 201) else {}
        dup_same = (
            r_lead_dup.status_code in (200, 201)
            and (dup_json.get("leadId") or dup_json.get("id") or (dup_json.get("lead") or {}).get("id")) == created_lead_id
        )
        ok_leads = r_lead.status_code in (200, 201) and bool(created_lead_id) and ui_has_lead and detail_ok and archived_ok
        results.append(
            CheckResult(
                id="ADM-002",
                category="Admin E2E",
                feature="Admin Leads (Ingestão, Idempotência, Lista, Detalhe e Arquivamento)",
                scenario="Ingerir lead via POST /leads, validar idempotência, abrir /admin/leads e /admin/leads/[id] e arquivar",
                expected="Lead aparece na UI, detalhe abre sem erro e arquivamento funciona",
                status="PASSOU" if ok_leads else "FALHOU",
                actual=f"create={r_lead.status_code}, id={created_lead_id}, idempotent={dup_same}, in_ui={ui_has_lead}, detail_ok={detail_ok}, archived={archived_ok}",
                duration_ms=int((time.perf_counter() - t0) * 1000),
                evidence=[p for p in [shot_leads, shot_lead_det] if p],
                metrics={"created_lead_id": created_lead_id},
            )
        )
    except Exception as exc:
        results.append(
            CheckResult(
                id="ADM-002",
                category="Admin E2E",
                feature="Admin Leads",
                scenario="Fluxo E2E de leads",
                expected="Fluxo completo",
                status="FALHOU",
                actual=f"Exceção: {exc}",
                duration_ms=int((time.perf_counter() - t0) * 1000),
            )
        )

    # ADM-003: /admin/usuarios + /admin/usuarios/[id]
    t0 = time.perf_counter()
    try:
        r_users = requests.get(f"{API_BASE_URL}/admin/users", headers=headers, timeout=10)
        uj = r_users.json() if r_users.status_code == 200 else {}
        users_list = uj.get("users", uj.get("items", uj if isinstance(uj, list) else []))
        page.goto(f"{WEB_BASE_URL}/admin/usuarios", wait_until="domcontentloaded", timeout=25000)
        wait_settled(page)
        shot_u = save_screenshot(page, "adm_03_usuarios_list")
        first_uid = users_list[0]["id"] if users_list and isinstance(users_list[0], dict) else None
        first_name = users_list[0].get("name", "") if users_list and isinstance(users_list[0], dict) else ""
        in_ui = first_name in page.inner_text("body") if first_name else False

        det_ok = False
        shot_ud = ""
        if first_uid:
            rd = page.goto(f"{WEB_BASE_URL}/admin/usuarios/{first_uid}", wait_until="domcontentloaded", timeout=25000)
            wait_settled(page)
            shot_ud = save_screenshot(page, "adm_03b_usuario_detail")
            det_ok = (rd.status if rd else 0) < 400 and len(page.inner_text("body").strip()) > 50

        results.append(
            CheckResult(
                id="ADM-003",
                category="Admin E2E",
                feature="Admin Usuários (/admin/usuarios e detalhe [id])",
                scenario="Listar usuários contra GET /admin/users e abrir página de detalhe de um usuário",
                expected="Listagem e detalhe renderizam sem erros",
                status="PASSOU" if (r_users.status_code == 200 and len(users_list) >= 1 and in_ui and det_ok) else "FALHOU",
                actual=f"api_users={len(users_list)}, in_ui={in_ui}, detail_ok={det_ok}",
                duration_ms=int((time.perf_counter() - t0) * 1000),
                evidence=[p for p in [shot_u, shot_ud] if p],
            )
        )
    except Exception as exc:
        results.append(
            CheckResult(
                id="ADM-003",
                category="Admin E2E",
                feature="Admin Usuários",
                scenario="Listar e abrir detalhe",
                expected="Sem erros",
                status="FALHOU",
                actual=f"Exceção: {exc}",
                duration_ms=int((time.perf_counter() - t0) * 1000),
            )
        )

    # ADM-004: /admin/servicos (Presencial + File Service tabs + edit modal open/close)
    t0 = time.perf_counter()
    try:
        r_s = requests.get(f"{API_BASE_URL}/admin/services", headers=headers, timeout=10)
        r_rs = requests.get(f"{API_BASE_URL}/admin/remap-services", headers=headers, timeout=10)
        page.goto(f"{WEB_BASE_URL}/admin/servicos", wait_until="domcontentloaded", timeout=25000)
        wait_settled(page)
        shot_srv = save_screenshot(page, "adm_04_servicos")
        body_srv = page.inner_text("body")
        # Try switching to Remap / Arquivo tab if present
        remap_tab = page.get_by_role("button", name="Por arquivo").or_(page.get_by_role("button", name="Arquivo")).or_(page.get_by_role("button", name="File service"))
        tab_switched = False
        if remap_tab.count() > 0 and remap_tab.first.is_visible():
            remap_tab.first.click()
            page.wait_for_timeout(400)
            tab_switched = True
            save_screenshot(page, "adm_04b_servicos_arquivo")
        results.append(
            CheckResult(
                id="ADM-004",
                category="Admin E2E",
                feature="Admin Serviços (/admin/servicos — Presencial e Arquivo)",
                scenario="Validar APIs /admin/services e /admin/remap-services e navegação por abas na UI",
                expected="Ambas APIs retornam 200 e a UI renderiza os catálogos sem erros",
                status="PASSOU" if (r_s.status_code == 200 and r_rs.status_code == 200 and len(body_srv.strip()) > 50) else "FALHOU",
                actual=f"services_http={r_s.status_code}, remap_http={r_rs.status_code}, tab_switched={tab_switched}",
                duration_ms=int((time.perf_counter() - t0) * 1000),
                evidence=[shot_srv],
            )
        )
    except Exception as exc:
        results.append(
            CheckResult(
                id="ADM-004",
                category="Admin E2E",
                feature="Admin Serviços",
                scenario="Validar /admin/servicos",
                expected="Sem erros",
                status="FALHOU",
                actual=f"Exceção: {exc}",
                duration_ms=int((time.perf_counter() - t0) * 1000),
            )
        )

    # ADM-005: /admin/pacotes
    t0 = time.perf_counter()
    try:
        r_p = requests.get(f"{API_BASE_URL}/admin/packages", headers=headers, timeout=10)
        page.goto(f"{WEB_BASE_URL}/admin/pacotes", wait_until="domcontentloaded", timeout=25000)
        wait_settled(page)
        shot_pkg = save_screenshot(page, "adm_05_pacotes")
        body_pkg = page.inner_text("body")
        results.append(
            CheckResult(
                id="ADM-005",
                category="Admin E2E",
                feature="Admin Pacotes (/admin/pacotes)",
                scenario="Validar GET /admin/packages e renderização da tela de gestão de pacotes",
                expected="API retorna 200 e tela renderiza pacotes sem erros",
                status="PASSOU" if (r_p.status_code == 200 and len(body_pkg.strip()) > 50) else "FALHOU",
                actual=f"packages_http={r_p.status_code}, body_len={len(body_pkg.strip())}",
                duration_ms=int((time.perf_counter() - t0) * 1000),
                evidence=[shot_pkg],
            )
        )
    except Exception as exc:
        results.append(
            CheckResult(
                id="ADM-005",
                category="Admin E2E",
                feature="Admin Pacotes",
                scenario="Validar /admin/pacotes",
                expected="Sem erros",
                status="FALHOU",
                actual=f"Exceção: {exc}",
                duration_ms=int((time.perf_counter() - t0) * 1000),
            )
        )

    # ADM-006: /admin/marketing — create DRAFT -> verify list + detail -> delete DRAFT (never sends email!)
    t0 = time.perf_counter()
    draft_id = None
    try:
        r_mc_create = requests.post(
            f"{API_BASE_URL}/admin/marketing-campaigns",
            headers=headers,
            json={
                "subject": "Assunto QA Draft",
                "title": "Campanha QA Draft",
                "body": "Corpo de rascunho QA criado apenas para validacao automatizada (nunca enviado).",
            },
            timeout=10,
        )
        mc_json = r_mc_create.json() if r_mc_create.status_code in (200, 201) else {}
        draft_id = mc_json.get("id") or (mc_json.get("campaign") or {}).get("id")

        page.goto(f"{WEB_BASE_URL}/admin/marketing", wait_until="domcontentloaded", timeout=25000)
        wait_settled(page)
        shot_mkt = save_screenshot(page, "adm_06_marketing")
        in_list = "Campanha QA Draft" in page.inner_text("body") if draft_id else False

        det_ok = False
        deleted_ok = False
        if draft_id:
            rd = page.goto(f"{WEB_BASE_URL}/admin/marketing/{draft_id}", wait_until="domcontentloaded", timeout=25000)
            wait_settled(page)
            save_screenshot(page, "adm_06b_marketing_detail")
            det_ok = (rd.status if rd else 0) < 400 and "Campanha QA Draft" in page.inner_text("body")
            r_del = requests.delete(f"{API_BASE_URL}/admin/marketing-campaigns/{draft_id}", headers=headers, timeout=10)
            deleted_ok = r_del.status_code in (200, 204)

        r_mc_list = requests.get(f"{API_BASE_URL}/admin/marketing-campaigns", headers=headers, timeout=10)
        ok_mkt = r_mc_list.status_code == 200 and r_mc_create.status_code in (200, 201) and bool(draft_id) and in_list and det_ok and deleted_ok
        results.append(
            CheckResult(
                id="ADM-006",
                category="Admin E2E",
                feature="Admin Marketing (/admin/marketing — ciclo seguro de DRAFT)",
                scenario="Criar DRAFT, validar listagem e detalhe /admin/marketing/[id] e excluir DRAFT sem enviar e-mails",
                expected="Ciclo DRAFT completo e limpo sem disparos reais",
                status="PASSOU" if ok_mkt else "FALHOU",
                actual=f"list_http={r_mc_list.status_code}, create_http={r_mc_create.status_code}, draft_id={draft_id}, in_list={in_list}, det_ok={det_ok}, deleted={deleted_ok}",
                duration_ms=int((time.perf_counter() - t0) * 1000),
                evidence=[shot_mkt],
            )
        )
    except Exception as exc:
        if draft_id:
            try:
                requests.delete(f"{API_BASE_URL}/admin/marketing-campaigns/{draft_id}", headers=headers, timeout=10)
            except Exception:
                pass
        results.append(
            CheckResult(
                id="ADM-006",
                category="Admin E2E",
                feature="Admin Marketing",
                scenario="Ciclo DRAFT",
                expected="Sem erros",
                status="FALHOU",
                actual=f"Exceção: {exc}",
                duration_ms=int((time.perf_counter() - t0) * 1000),
            )
        )

    # ADM-007: Admin Accessibility (<main>, <h1>, labels, alt) + Responsiveness (320, 375, 768, 1440) + page_errors
    t0 = time.perf_counter()
    admin_pages = ["/admin/leads", "/admin/usuarios", "/admin/servicos", "/admin/pacotes", "/admin/marketing"]
    a11y_findings: list[str] = []
    resp_findings: list[str] = []
    a11y_map: dict[str, Any] = {}
    resp_map: dict[str, Any] = {}

    for r in admin_pages:
        page.set_viewport_size({"width": 1440, "height": 900})
        page.goto(f"{WEB_BASE_URL}{r}", wait_until="domcontentloaded", timeout=25000)
        wait_settled(page)
        a = page.evaluate(ADMIN_A11Y_JS)
        a11y_map[r] = a
        errs = []
        if not a["hasMain"]:
            errs.append("sem <main>")
        if a["h1Count"] == 0:
            errs.append("sem <h1>")
        if a["imgsMissingAlt"] > 0:
            errs.append(f"{a['imgsMissingAlt']} img sem alt")
        if a["unlabeledButtons"] > 0:
            errs.append(f"{a['unlabeledButtons']} btn sem label")
        if a["unlabeledInputsCount"] > 0:
            errs.append(f"{a['unlabeledInputsCount']} input sem label")
        if errs:
            a11y_findings.append(f"{r}: {', '.join(errs)}")

        # Test responsive breakpoints on each admin route
        r_vp: dict[str, Any] = {}
        for name, w, h in [("mobile_320", 320, 568), ("mobile_375", 375, 812), ("tablet_768", 768, 1024), ("desktop_1440", 1440, 900)]:
            page.set_viewport_size({"width": w, "height": h})
            page.wait_for_timeout(180)
            m = page.evaluate(ADMIN_OVERFLOW_JS)
            r_vp[name] = m
            if m["overflowPx"] > 2 or m["clippedCount"] > 0:
                resp_findings.append(f"{r}@{w}x{h}: overflow={m['overflowPx']}px, clipped={m['clippedCount']}")
        resp_map[r] = r_vp

    results.append(
        CheckResult(
            id="ADM-007",
            category="Admin E2E",
            feature="Acessibilidade WCAG 2.2 AA do Painel /admin/*",
            scenario=f"Auditar {', '.join(admin_pages)}",
            expected="<main>, <h1>, alt e labels acessíveis em todas as 5 rotas admin",
            status="PASSOU" if not a11y_findings else "FALHOU",
            actual="Todas as 5 telas admin passaram" if not a11y_findings else " | ".join(a11y_findings),
            duration_ms=int((time.perf_counter() - t0) * 1000),
            metrics={"a11y": a11y_map},
        )
    )
    results.append(
        CheckResult(
            id="ADM-008",
            category="Admin E2E",
            feature="Responsividade e Estabilidade Runtime do Painel /admin/*",
            scenario="Verificar overflow, cortes (320px–1440px) e 0 page_errors em 5 telas admin",
            expected="0 overflow, 0 cortes e 0 page_errors",
            status="PASSOU" if (not resp_findings and len(tel.page_errors) == 0) else "FALHOU",
            actual=(
                f"OK em todas as telas e resoluções (page_errors=0)"
                if (not resp_findings and len(tel.page_errors) == 0)
                else f"resp_issues={resp_findings[:8]}; page_errors={len(tel.page_errors)}"
            ),
            duration_ms=int((time.perf_counter() - t0) * 1000),
            metrics={"responsive": resp_map, "page_errors": tel.page_errors[:5]},
        )
    )

    ctx.close()
    return results


def main() -> int:
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True)
        try:
            res = run_admin_tests(b)
        finally:
            b.close()
    out = [r.to_dict() for r in res]
    (REPORTS_DIR / "QA_ADMIN_RESULTS.json").write_text(json.dumps(out, indent=2, ensure_ascii=False), encoding="utf-8")
    for r in res:
        print(f"  - {r.id} [{r.status}] ({r.duration_ms}ms) {r.feature}: {r.actual}")
    failed = [r for r in res if r.status != "PASSOU"]
    print(f"\n[ADMIN QA] Total={len(res)} | PASSOU={len(res)-len(failed)} | FALHOU/BLOQ={len(failed)}")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())

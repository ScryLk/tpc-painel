"""Regression tests targeting every confirmed issue from the QA Audit (ISS-001..ISS-009).

Run BEFORE fixes to reproduce failures, and AFTER fixes to confirm resolution:
    qa/.venv/bin/python qa/tests/regression/test_qa_fixes.py
"""
from __future__ import annotations

import json
import sys
import time
from pathlib import Path

QA_DIR = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(QA_DIR))

import requests
from playwright.sync_api import sync_playwright

from fixtures.config import (
    API_BASE_URL,
    WEB_BASE_URL,
    authenticate_page,
    save_screenshot,
    wait_settled,
)


def main() -> int:
    report: dict[str, dict] = {}
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)

        # --- Unauthenticated tests: ISS-002 (/legal/*), ISS-003 (redirect to internal /sign-in), ISS-004 (hooks error on /) ---
        ctx = browser.new_context(viewport={"width": 1440, "height": 900})
        page = ctx.new_page()
        page_errors: list[dict] = []
        preload_warnings: list[str] = []

        def on_pageerror(err):
            page_errors.append({"message": str(err), "stack": getattr(err, "stack", "")})

        def on_console(msg):
            if msg.type == "warning" and "preloaded using link preload" in msg.text:
                preload_warnings.append(msg.text)

        page.on("pageerror", on_pageerror)
        page.on("console", on_console)

        # ISS-004: / -> /sign-in should have 0 page_errors
        page.goto(f"{WEB_BASE_URL}/", wait_until="domcontentloaded", timeout=25000)
        wait_settled(page)
        report["ISS-004_unauth"] = {
            "passed": "/sign-in" in page.url and len(page_errors) == 0,
            "url": page.url,
            "page_errors": page_errors.copy(),
        }

        # ISS-009a: No unused preload warning for _LOGO_TCP.png
        report["ISS-009_preload"] = {
            "passed": len(preload_warnings) == 0,
            "warnings": preload_warnings.copy(),
        }

        # ISS-002: /legal/termos and /legal/privacidade publicly accessible
        legal_results = {}
        for slug in ("/legal/termos", "/legal/privacidade"):
            resp = page.goto(f"{WEB_BASE_URL}{slug}", wait_until="domcontentloaded", timeout=20000)
            wait_settled(page)
            legal_results[slug] = {
                "status": resp.status if resp else 0,
                "url": page.url,
                "public": slug in page.url and "/sign-in" not in page.url and "accounts.dev" not in page.url,
            }
        report["ISS-002_legal_public"] = {
            "passed": all(v["public"] and v["status"] == 200 for v in legal_results.values()),
            "details": legal_results,
        }

        # ISS-003: Protected route redirects to internal /sign-in (NOT accounts.dev)
        page.goto(f"{WEB_BASE_URL}/dashboard", wait_until="domcontentloaded", timeout=20000)
        wait_settled(page)
        report["ISS-003_internal_signin_redirect"] = {
            "passed": page.url.startswith(f"{WEB_BASE_URL}/sign-in") and "accounts.dev" not in page.url,
            "final_url": page.url,
        }
        ctx.close()

        # --- Authenticated tests: ISS-001, ISS-005, ISS-006, ISS-007 ---
        actx = browser.new_context(viewport={"width": 1440, "height": 900})
        apage = actx.new_page()
        auth_page_errors: list[dict] = []
        apage.on("pageerror", lambda err: auth_page_errors.append({"url": apage.url, "message": str(err), "stack": getattr(err, "stack", "")}))

        logged_in = authenticate_page(apage)
        assert logged_in, "Could not authenticate test user via Clerk ticket"

        # ISS-006: <main> landmark + <h1> on /dashboard, /catalogo/presencial, /pontos/comprar, /garagem, /perfil
        a11y_details = {}
        for r in ("/dashboard", "/catalogo/presencial", "/pontos/comprar", "/garagem", "/perfil"):
            apage.goto(f"{WEB_BASE_URL}{r}", wait_until="domcontentloaded", timeout=25000)
            wait_settled(apage)
            info = apage.evaluate(
                """() => ({
                    hasMain: !!document.querySelector('main, [role="main"]'),
                    h1Count: Array.from(document.querySelectorAll('h1')).filter(e => e.offsetParent !== null).length
                })"""
            )
            a11y_details[r] = info
        report["ISS-006_a11y_main_h1"] = {
            "passed": all(v["hasMain"] and v["h1Count"] >= 1 for v in a11y_details.values()),
            "details": a11y_details,
        }

        # ISS-005: /perfil mobile responsiveness (320x568, 375x812, 390x844) -> 0 clipped, 0 overflow
        apage.goto(f"{WEB_BASE_URL}/perfil", wait_until="domcontentloaded", timeout=25000)
        wait_settled(apage)
        perfil_mobile = {}
        for w, h in ((320, 568), (375, 812), (390, 844)):
            apage.set_viewport_size({"width": w, "height": h})
            apage.wait_for_timeout(250)
            m = apage.evaluate(
                """() => {
                    const vw = window.innerWidth;
                    const overflowPx = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - vw;
                    const clipped = [];
                    for (const el of document.querySelectorAll('button, a, input, select, textarea')) {
                        const r = el.getBoundingClientRect();
                        if (r.width === 0 || r.height === 0) continue;
                        const cs = getComputedStyle(el);
                        if (cs.visibility === 'hidden' || cs.display === 'none') continue;
                        if (r.right > vw + 4) {
                            clipped.push({ tag: el.tagName, text: (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 30), right: Math.round(r.right), vw });
                        }
                    }
                    return { overflowPx: Math.round(overflowPx), clippedCount: clipped.length, sample: clipped.slice(0, 5) };
                }"""
            )
            perfil_mobile[f"{w}x{h}"] = m
        save_screenshot(apage, "reg_perfil_mobile_390x844", full_page=False)
        report["ISS-005_perfil_mobile"] = {
            "passed": all(v["overflowPx"] <= 2 and v["clippedCount"] == 0 for v in perfil_mobile.values()),
            "details": perfil_mobile,
        }

        # ISS-001: /servico/[id]/agendar without active car redirects cleanly and quickly (< 10s) and does not hang server
        apage.set_viewport_size({"width": 1440, "height": 900})
        servs = requests.get(f"{API_BASE_URL}/servicos", timeout=10).json().get("servicos", [])
        first_id = servs[0]["id"] if servs else ""
        t0 = time.perf_counter()
        try:
            apage.goto(f"{WEB_BASE_URL}/servico/{first_id}/agendar", wait_until="domcontentloaded", timeout=20000)
            wait_settled(apage)
            elapsed_ms = int((time.perf_counter() - t0) * 1000)
            after_agendar_url = apage.url
            t1 = time.perf_counter()
            apage.goto(f"{WEB_BASE_URL}/pontos/comprar", wait_until="domcontentloaded", timeout=15000)
            wait_settled(apage)
            next_elapsed_ms = int((time.perf_counter() - t1) * 1000)
            report["ISS-001_agendar_redirect"] = {
                "passed": elapsed_ms < 10000 and next_elapsed_ms < 10000 and "/pontos/comprar" in apage.url,
                "agendar_redirect_url": after_agendar_url,
                "agendar_ms": elapsed_ms,
                "subsequent_nav_ms": next_elapsed_ms,
            }
        except Exception as exc:
            report["ISS-001_agendar_redirect"] = {
                "passed": False,
                "error": str(exc),
                "elapsed_ms": int((time.perf_counter() - t0) * 1000),
            }

        # ISS-007: 0 page_errors during authenticated navigation
        report["ISS-007_auth_page_errors"] = {
            "passed": len(auth_page_errors) == 0,
            "page_errors": auth_page_errors,
        }

        actx.close()
        browser.close()

    print(json.dumps(report, indent=2, ensure_ascii=False))
    failed = [k for k, v in report.items() if not v["passed"]]
    print(f"\n[REGRESSION SUMMARY] Passed: {len(report)-len(failed)}/{len(report)} | Failed: {failed}")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())

"""Cross-browser compatibility QA suite (Chromium, Firefox, WebKit)."""
from __future__ import annotations

import json
import sys
import time
from pathlib import Path

QA_DIR = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(QA_DIR))

from playwright.sync_api import sync_playwright

from fixtures.config import (
    REPORTS_DIR,
    WEB_BASE_URL,
    PageTelemetry,
    authenticate_page,
    save_screenshot,
    wait_settled,
)


def run_for_engine(p, engine_name: str) -> dict:
    t0 = time.perf_counter()
    try:
        browser = getattr(p, engine_name).launch(headless=True)
    except Exception as exc:
        return {"engine": engine_name, "passed": False, "error": str(exc)}

    version = browser.version
    ctx = browser.new_context(viewport={"width": 1440, "height": 900})
    page = ctx.new_page()
    tel = PageTelemetry()
    tel.attach(page)
    checks = {}

    try:
        # 1. Public /legal/termos & root redirect -> /sign-in
        r_leg = page.goto(f"{WEB_BASE_URL}/legal/termos", wait_until="domcontentloaded", timeout=25000)
        wait_settled(page)
        checks["legal_public"] = (r_leg.status if r_leg else 0) == 200 and "/legal/termos" in page.url

        page.goto(f"{WEB_BASE_URL}/", wait_until="domcontentloaded", timeout=25000)
        wait_settled(page)
        checks["root_to_signin"] = "/sign-in" in page.url

        # 2. Authenticate and visit core pages
        logged = authenticate_page(page)
        checks["auth_login"] = logged

        if logged:
            for slug in ("/dashboard", "/catalogo/presencial", "/pontos/comprar", "/perfil"):
                resp = page.goto(f"{WEB_BASE_URL}{slug}", wait_until="domcontentloaded", timeout=25000)
                wait_settled(page)
                ok = (resp.status if resp else 0) == 200 and len(page.inner_text("body").strip()) > 40
                checks[f"route_{slug.strip('/').replace('/', '_')}"] = ok

            # 3. Mobile 375x812 overflow + clipped check on /perfil
            page.set_viewport_size({"width": 375, "height": 812})
            page.wait_for_timeout(250)
            m = page.evaluate(
                """() => {
                  const vw = window.innerWidth;
                  const overflowPx = Math.round(Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - vw);
                  let clipped = 0;
                  for (const el of document.querySelectorAll('button, a, input, select, textarea')) {
                    const r = el.getBoundingClientRect();
                    if (r.width === 0 || r.height === 0) continue;
                    const cs = getComputedStyle(el);
                    if (cs.visibility === 'hidden' || cs.display === 'none') continue;
                    if (r.right > vw + 4) clipped++;
                  }
                  return { overflowPx, clipped };
                }"""
            )
            checks["mobile_perfil_375_clean"] = m["overflowPx"] <= 2 and m["clipped"] == 0
            save_screenshot(page, f"xbrowser_{engine_name}_perfil_375", full_page=False)

        checks["zero_page_errors"] = len(tel.page_errors) == 0
        passed = all(checks.values())
        return {
            "engine": engine_name,
            "version": version,
            "passed": passed,
            "duration_ms": int((time.perf_counter() - t0) * 1000),
            "checks": checks,
            "page_errors": tel.page_errors[:5],
        }
    finally:
        ctx.close()
        browser.close()


def main() -> int:
    results = []
    with sync_playwright() as p:
        for eng in ("chromium", "firefox", "webkit"):
            print(f"[XBROWSER] Testing {eng}...", flush=True)
            res = run_for_engine(p, eng)
            print(f"  - {eng} ({res.get('version', '?')}): passed={res['passed']} ({res.get('duration_ms', 0)}ms) checks={res.get('checks')}", flush=True)
            results.append(res)

    (REPORTS_DIR / "QA_CROSS_BROWSER.json").write_text(json.dumps(results, indent=2, ensure_ascii=False), encoding="utf-8")
    all_ok = all(r["passed"] for r in results)
    print(f"\n[XBROWSER SUMMARY] Passed: {sum(1 for r in results if r['passed'])}/{len(results)}")
    return 0 if all_ok else 1


if __name__ == "__main__":
    raise SystemExit(main())

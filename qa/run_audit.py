"""Master QA Audit Runner for TPC Painel.

Usage:
    qa/.venv/bin/python qa/run_audit.py
"""
from __future__ import annotations

import json
import platform
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

QA_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(QA_DIR))

from playwright.sync_api import sync_playwright

from fixtures.config import API_BASE_URL, LOGS_DIR, REPORTS_DIR, ROOT_DIR, WEB_BASE_URL
from tests.accessibility.test_accessibility import run_accessibility_tests
from tests.authentication.test_auth_clerk import run_auth_tests
from tests.functional.test_functional_flows import run_functional_tests
from tests.integrations.test_api_integrations import run_integration_tests
from tests.navigation.test_navigation import run_navigation_tests
from tests.performance.test_performance import run_performance_tests
from tests.permissions.test_permissions import run_permission_tests
from tests.regression.test_exploratory import run_exploratory_tests
from tests.responsive.test_responsive import run_responsive_tests


def main() -> int:
    started_at = datetime.now(timezone.utc).isoformat()
    t_total = time.perf_counter()
    all_results = []

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        browser_version = browser.version
        try:
            suites = [
                ("navigation", run_navigation_tests),
                ("authentication", run_auth_tests),
                ("permissions", run_permission_tests),
                ("functional", run_functional_tests),
                ("responsive", run_responsive_tests),
                ("accessibility", run_accessibility_tests),
                ("performance", run_performance_tests),
                ("integrations", run_integration_tests),
                ("exploratory", run_exploratory_tests),
            ]
            for name, runner in suites:
                print(f"[QA] Running suite: {name}...", flush=True)
                res = runner(browser)
                for r in res:
                    print(f"  - {r.id} [{r.status}] ({r.duration_ms}ms) {r.feature}: {r.actual[:120]}", flush=True)
                all_results.extend(res)
        finally:
            browser.close()

    total_ms = int((time.perf_counter() - t_total) * 1000)
    counts = {
        "total": len(all_results),
        "PASSOU": sum(1 for r in all_results if r.status == "PASSOU"),
        "FALHOU": sum(1 for r in all_results if r.status == "FALHOU"),
        "BLOQUEADO": sum(1 for r in all_results if r.status == "BLOQUEADO"),
        "NAO_EXECUTADO": sum(1 for r in all_results if r.status == "NÃO EXECUTADO"),
    }

    payload = {
        "project": "tpc-painel",
        "started_at": started_at,
        "duration_ms": total_ms,
        "environment": {
            "os": platform.platform(),
            "python": platform.python_version(),
            "browser": f"chromium {browser_version}",
            "browsers_not_installed": ["firefox", "webkit"],
            "web_url": WEB_BASE_URL,
            "api_url": API_BASE_URL,
            "mode": "local_dev_with_vps_postgres_redis",
        },
        "summary": counts,
        "tests": [r.to_dict() for r in all_results],
    }

    out_json = REPORTS_DIR / "QA_RESULTS.json"
    out_json.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
    # Also write a copy at repo root for convenience
    (ROOT_DIR / "QA_RESULTS.json").write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")

    log_file = LOGS_DIR / "last_run_summary.txt"
    log_lines = [
        f"Started: {started_at}",
        f"Duration: {total_ms} ms",
        f"Summary: {counts}",
        "",
    ] + [f"{r.id} | {r.status} | {r.feature} | {r.actual}" for r in all_results]
    log_file.write_text("\n".join(log_lines), encoding="utf-8")

    print(f"\n[QA] Finished in {total_ms}ms | Summary: {counts}", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

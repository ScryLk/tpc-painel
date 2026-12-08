"""Shared QA configuration, Clerk test-session helper, and Playwright telemetry collectors."""
from __future__ import annotations

import json
import os
import re
import time
from dataclasses import dataclass, field, asdict
from pathlib import Path
from typing import Any

import requests

ROOT_DIR = Path(__file__).resolve().parents[2]
QA_DIR = Path(__file__).resolve().parents[1]
SCREENSHOTS_DIR = QA_DIR / "screenshots"
LOGS_DIR = QA_DIR / "logs"
REPORTS_DIR = QA_DIR / "reports"
TRACES_DIR = QA_DIR / "traces"

for _d in (SCREENSHOTS_DIR, LOGS_DIR, REPORTS_DIR, TRACES_DIR):
    _d.mkdir(parents=True, exist_ok=True)

WEB_BASE_URL = os.environ.get("QA_WEB_URL", "http://localhost:3010")
API_BASE_URL = os.environ.get("QA_API_URL", "http://127.0.0.1:3011")
DEV_CLERK_USER_ID = os.environ.get("QA_CLERK_USER_ID", "user_3DzX0oaKecwpTC8P8lUA12sWGER")
DEV_ADMIN_CLERK_USER_ID = os.environ.get("QA_ADMIN_CLERK_USER_ID", "user_3EGPeuLMH8t4evZZzPuL2QmXgBv")

RESPONSIVE_VIEWPORTS: list[tuple[str, int, int]] = [
    ("smartphone_small", 320, 568),
    ("smartphone", 375, 812),
    ("smartphone_modern", 390, 844),
    ("smartphone_large", 430, 932),
    ("tablet", 768, 1024),
    ("tablet_landscape", 1024, 768),
    ("notebook", 1280, 720),
    ("desktop", 1440, 900),
    ("full_hd", 1920, 1080),
    ("ultrawide", 2560, 1080),
]


def load_env_file(path: Path | None = None) -> dict[str, str]:
    env_path = path or (ROOT_DIR / ".env")
    values: dict[str, str] = {}
    if not env_path.exists():
        return values
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        values[k.strip()] = v.strip().strip('"').strip("'")
    return values


def create_clerk_sign_in_ticket(user_id: str = DEV_CLERK_USER_ID) -> str | None:
    """Mint a short-lived Clerk sign-in ticket for authorized local dev testing."""
    env = load_env_file()
    secret = os.environ.get("CLERK_SECRET_KEY") or env.get("CLERK_SECRET_KEY")
    if not secret or secret.startswith("sk_test_replace"):
        return None
    resp = requests.post(
        "https://api.clerk.com/v1/sign_in_tokens",
        headers={
            "Authorization": f"Bearer {secret}",
            "Content-Type": "application/json",
        },
        json={"user_id": user_id, "expires_in_seconds": 300},
        timeout=15,
    )
    if resp.status_code not in (200, 201):
        return None
    data = resp.json()
    return data.get("token")


def authenticate_page(page: Any, user_id: str = DEV_CLERK_USER_ID) -> bool:
    """Authenticate a Playwright page using Clerk's __clerk_ticket flow."""
    ticket = create_clerk_sign_in_ticket(user_id)
    if not ticket:
        return False
    page.goto(f"{WEB_BASE_URL}/sign-in?__clerk_ticket={ticket}", wait_until="domcontentloaded", timeout=30000)
    try:
        page.wait_for_url(re.compile(r"/dashboard"), timeout=20000)
        page.wait_for_load_state("networkidle", timeout=15000)
        return True
    except Exception:
        # Fallback: visit dashboard directly if Clerk set cookie but stayed on /sign-in
        page.goto(f"{WEB_BASE_URL}/dashboard", wait_until="domcontentloaded", timeout=20000)
        try:
            page.wait_for_load_state("networkidle", timeout=10000)
        except Exception:
            pass
        return "/dashboard" in page.url


def get_clerk_jwt_from_page(page: Any) -> str | None:
    """Extract an active Clerk JWT from window.Clerk in an authenticated browser tab."""
    try:
        token = page.evaluate(
            """async () => {
                if (!window.Clerk) return null;
                if (!window.Clerk.loaded) await window.Clerk.load();
                if (!window.Clerk.session) return null;
                return await window.Clerk.session.getToken();
            }"""
        )
        return token
    except Exception:
        return None


@dataclass
class PageTelemetry:
    console_errors: list[str] = field(default_factory=list)
    console_warnings: list[str] = field(default_factory=list)
    page_errors: list[str] = field(default_factory=list)
    failed_requests: list[dict[str, Any]] = field(default_factory=list)
    http_errors: list[dict[str, Any]] = field(default_factory=list)

    def attach(self, page: Any) -> None:
        def on_console(msg: Any) -> None:
            t = msg.type
            txt = msg.text
            if t == "error":
                self.console_errors.append(txt)
            elif t == "warning":
                self.console_warnings.append(txt)

        def on_pageerror(err: Any) -> None:
            self.page_errors.append(str(err))

        def on_requestfailed(req: Any) -> None:
            self.failed_requests.append(
                {
                    "url": req.url,
                    "method": req.method,
                    "failure": req.failure,
                }
            )

        def on_response(resp: Any) -> None:
            if resp.status >= 400:
                self.http_errors.append(
                    {
                        "url": resp.url,
                        "status": resp.status,
                        "method": resp.request.method,
                    }
                )

        page.on("console", on_console)
        page.on("pageerror", on_pageerror)
        page.on("requestfailed", on_requestfailed)
        page.on("response", on_response)

    def snapshot(self) -> dict[str, Any]:
        return asdict(self)


def save_screenshot(page: Any, name: str, full_page: bool = True) -> str:
    safe = re.sub(r"[^a-zA-Z0-9._-]+", "_", name)
    path = SCREENSHOTS_DIR / f"{safe}.png"
    page.screenshot(path=str(path), full_page=full_page)
    return str(path.relative_to(ROOT_DIR))


def wait_settled(page: Any, timeout: int = 12000) -> None:
    try:
        page.wait_for_load_state("networkidle", timeout=timeout)
    except Exception:
        pass
    page.wait_for_timeout(400)


@dataclass
class CheckResult:
    id: str
    category: str
    feature: str
    scenario: str
    expected: str
    status: str  # PASSOU | FALHOU | BLOQUEADO | NÃO EXECUTADO | NÃO APLICÁVEL
    actual: str
    duration_ms: int = 0
    evidence: list[str] = field(default_factory=list)
    metrics: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


def timed_check(fn: Any) -> tuple[Any, int]:
    t0 = time.perf_counter()
    res = fn()
    return res, int((time.perf_counter() - t0) * 1000)

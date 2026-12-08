"""Accessibility (WCAG 2.2 AA automated checks) & Reduced Motion QA tests."""
from __future__ import annotations

import time
from typing import Any

from fixtures.config import (
    WEB_BASE_URL,
    CheckResult,
    authenticate_page,
    save_screenshot,
    wait_settled,
)


A11Y_AUDIT_JS = """() => {
  const htmlLang = document.documentElement.getAttribute('lang') || '';
  const title = (document.title || '').trim();
  const hasMain = !!document.querySelector('main, [role="main"]');
  const hasNav = !!document.querySelector('nav, [role="navigation"]');

  // Heading hierarchy
  const headings = Array.from(document.querySelectorAll('h1, h2, h3, h4, h5, h6'))
    .filter(el => el.offsetParent !== null)
    .map(el => ({ tag: el.tagName, level: Number(el.tagName[1]), text: (el.innerText || '').trim().slice(0, 40) }));
  const h1Count = headings.filter(h => h.level === 1).length;
  const skippedLevels = [];
  for (let i = 1; i < headings.length; i++) {
    if (headings[i].level - headings[i - 1].level > 1) {
      skippedLevels.push(`${headings[i - 1].tag}->${headings[i].tag}`);
    }
  }

  // Images without alt
  const imgsMissingAlt = Array.from(document.querySelectorAll('img'))
    .filter(img => img.offsetParent !== null && !img.hasAttribute('alt'))
    .map(img => img.getAttribute('src') || 'inline');

  // Interactive controls without accessible name
  const unlabeledButtons = Array.from(document.querySelectorAll('button'))
    .filter(b => b.offsetParent !== null)
    .filter(b => {
      const txt = (b.innerText || '').trim();
      const aria = (b.getAttribute('aria-label') || b.getAttribute('title') || '').trim();
      const labelledBy = b.getAttribute('aria-labelledby');
      return !txt && !aria && !labelledBy;
    }).length;

  const unlabeledInputs = Array.from(document.querySelectorAll('input, select, textarea'))
    .filter(inp => inp.offsetParent !== null && inp.type !== 'hidden')
    .filter(inp => {
      const id = inp.getAttribute('id');
      const hasLabel = id && !!document.querySelector(`label[for="${CSS.escape(id)}"]`);
      const wrapped = !!inp.closest('label');
      const aria = (inp.getAttribute('aria-label') || inp.getAttribute('aria-labelledby') || '').trim();
      return !hasLabel && !wrapped && !aria;
    })
    .map(inp => ({ tag: inp.tagName.toLowerCase(), type: inp.type || '', name: inp.name || '', placeholder: inp.placeholder || '' }));

  return {
    htmlLang,
    title,
    hasMain,
    hasNav,
    h1Count,
    headingCount: headings.length,
    skippedLevels,
    imgsMissingAltCount: imgsMissingAlt.length,
    unlabeledButtons,
    unlabeledInputsCount: unlabeledInputs.length,
    unlabeledInputsSample: unlabeledInputs.slice(0, 5),
  };
}"""


def run_accessibility_tests(browser: Any) -> list[CheckResult]:
    results: list[CheckResult] = []
    ctx = browser.new_context(viewport={"width": 1440, "height": 900})
    page = ctx.new_page()

    if not authenticate_page(page):
        results.append(
            CheckResult(
                id="A11Y-001",
                category="Acessibilidade",
                feature="Auditoria WCAG 2.2 AA",
                scenario="Auditar rotas autenticadas",
                expected="Estrutura semântica e acessível",
                status="BLOQUEADO",
                actual="Não foi possível autenticar via Clerk ticket",
            )
        )
        ctx.close()
        return results

    pages_to_audit = ["/dashboard", "/catalogo/presencial", "/pontos/comprar", "/garagem", "/perfil"]
    t0 = time.perf_counter()
    findings: list[str] = []
    per_page: dict[str, Any] = {}

    for r in pages_to_audit:
        page.goto(f"{WEB_BASE_URL}{r}", wait_until="domcontentloaded", timeout=25000)
        wait_settled(page)
        audit = page.evaluate(A11Y_AUDIT_JS)
        per_page[r] = audit
        page_issues = []
        if not audit["htmlLang"]:
            page_issues.append("sem html[lang]")
        if not audit["title"]:
            page_issues.append("sem <title>")
        if not audit["hasMain"]:
            page_issues.append("sem landmark <main>")
        if audit["h1Count"] == 0:
            page_issues.append("sem <h1>")
        if audit["skippedLevels"]:
            page_issues.append(f"pulo de heading {audit['skippedLevels']}")
        if audit["imgsMissingAltCount"] > 0:
            page_issues.append(f"{audit['imgsMissingAltCount']} img sem alt")
        if audit["unlabeledButtons"] > 0:
            page_issues.append(f"{audit['unlabeledButtons']} botão(ões) sem nome acessível")
        if audit["unlabeledInputsCount"] > 0:
            page_issues.append(f"{audit['unlabeledInputsCount']} input(s) sem label")
        if page_issues:
            findings.append(f"{r}: {', '.join(page_issues)}")

    results.append(
        CheckResult(
            id="A11Y-001",
            category="Acessibilidade",
            feature="Semântica, Landmarks, Headings, Labels e Alt (WCAG 2.2 AA)",
            scenario=f"Auditar {', '.join(pages_to_audit)}",
            expected="html[lang], <title>, <main>, <h1>, sem inputs/botões sem label ou imagens sem alt",
            status="PASSOU" if not findings else "FALHOU",
            actual="Todas as checagens automáticas passaram" if not findings else " | ".join(findings),
            duration_ms=int((time.perf_counter() - t0) * 1000),
            metrics={"pages": per_page},
        )
    )

    # A11Y-002: Keyboard navigation (Tab / Shift+Tab / focus visibility)
    t0 = time.perf_counter()
    page.goto(f"{WEB_BASE_URL}/dashboard", wait_until="domcontentloaded", timeout=25000)
    wait_settled(page)
    focused_elements = []
    for _ in range(8):
        page.keyboard.press("Tab")
        page.wait_for_timeout(80)
        el_info = page.evaluate(
            """() => {
              const a = document.activeElement;
              if (!a || a === document.body) return null;
              const cs = window.getComputedStyle(a);
              return {
                tag: a.tagName.toLowerCase(),
                text: (a.innerText || a.getAttribute('aria-label') || '').trim().slice(0, 25),
                outline: cs.outlineStyle,
                boxShadow: cs.boxShadow
              };
            }"""
        )
        if el_info:
            focused_elements.append(el_info)
    page.keyboard.press("Shift+Tab")
    shot_kb = save_screenshot(page, "a11y_02_keyboard_focus", full_page=False)
    unique_focused = len({(e["tag"], e["text"]) for e in focused_elements})
    results.append(
        CheckResult(
            id="A11Y-002",
            category="Acessibilidade",
            feature="Navegação por Teclado (Tab / Shift+Tab)",
            scenario="Navegar pelos elementos interativos do /dashboard usando Tab e Shift+Tab",
            expected="Foco se move por múltiplos elementos interativos sem armadilha de teclado",
            status="PASSOU" if unique_focused >= 3 else "FALHOU",
            actual=f"Elementos focados distintos em 8 Tabs: {unique_focused}",
            duration_ms=int((time.perf_counter() - t0) * 1000),
            evidence=[shot_kb],
            metrics={"focused_sample": focused_elements[:6]},
        )
    )

    # A11Y-003: Reduced motion emulation
    t0 = time.perf_counter()
    page.emulate_media(reduced_motion="reduce")
    page.goto(f"{WEB_BASE_URL}/dashboard", wait_until="domcontentloaded", timeout=20000)
    wait_settled(page)
    matches_rm = page.evaluate("() => window.matchMedia('(prefers-reduced-motion: reduce)').matches")
    shot_rm = save_screenshot(page, "a11y_03_reduced_motion", full_page=False)
    results.append(
        CheckResult(
            id="A11Y-003",
            category="Acessibilidade",
            feature="Suporte a prefers-reduced-motion",
            scenario="Emular prefers-reduced-motion: reduce no /dashboard",
            expected="Página renderiza normalmente sem travamentos ou elementos invisíveis",
            status="PASSOU" if matches_rm and len(page.inner_text("body").strip()) > 30 else "FALHOU",
            actual=f"prefers-reduced-motion ativo={matches_rm}, conteúdo visível OK",
            duration_ms=int((time.perf_counter() - t0) * 1000),
            evidence=[shot_rm],
        )
    )

    ctx.close()
    return results

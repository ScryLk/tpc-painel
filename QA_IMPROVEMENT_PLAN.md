# Plano de Melhorias — TPC Painel (Status Final Pré-CRM)

## 1. Concluídos (100% dos itens P1, P2, Admin, Touch Targets e Cross-Browser)
- [x] **ISS-001 (P1):** Guarda JSON SSR em `apps/web/lib/api/server.ts` + redirect direto `/servico/[id]/agendar` → `/garagem?add=1`.
- [x] **ISS-002 (P1):** `/legal/termos` e `/legal/privacidade` liberadas em `apps/web/middleware.ts`.
- [x] **ISS-003 (P1):** Redirect unauthenticated mantido em `/sign-in` interno (`middleware.ts`, `layout.tsx`, `.env.example`).
- [x] **ISS-004 / ISS-007 (P1/P2):** Redirects HTTP 307 no `middleware.ts` eliminaram `Rendered more hooks` (`0 page_errors`).
- [x] **ISS-005 (P2):** Layout responsivo de `/perfil` corrigido (`0` cortes em `320px–2560px`).
- [x] **ISS-006 (P2):** `<main>` em `ClientShell`/`AdminShell` e `<h1>` em `/catalogo/presencial`, `/catalogo/arquivo` e `/perfil`.
- [x] **ISS-009 (P3):** Preload redundante removido, `typedRoutes: true` atualizado e 4 alvos `< 24px` mobile ajustados com `min-h-6` (`0` avisos de toque).
- [x] **ISS-010 (P2 — Admin):** `aria-label` adicionado na busca de `/admin/usuarios`.
- [x] **ISS-011 (P2 — Admin):** `flex-wrap` nas barras de `/admin/leads` e `/admin/servicos` (`0` cortes em `320px–1440px`).
- [x] **Cobertura completa executada:** `/admin/*` E2E (8/8), Cross-Browser Chromium/Firefox/WebKit (3/3), Vitest (167/167), `next build` + `tsc` (0 erros).

---

## 2. Itens Futuros (Opcional / Pós-CRM / Pré-Go-Live)
1. **Chaves de produção do Clerk + domínio próprio:** Trocar `pk_test_`/`sk_test_` pelas chaves `live` no ambiente de produção.
2. **Homologação Mercado Pago (Sandbox):** Quando reativar pagamentos, adicionar cenário E2E isolado em sandbox para Pix/cartão + webhook HMAC.
3. **CI/CD no GitHub Actions:** Conectar `qa/run_audit.py`, `test_admin_e2e.py`, `test_qa_fixes.py` e `test_cross_browser.py` no pipeline de PRs.
4. **Padronização `v2` do envelope JSON (`ISS-008` — P3):** Unificar chaves `servicos`/`pacotes`/`services` quando houver nova versão de API.
5. **Auditoria manual de leitor de tela (VoiceOver/NVDA):** Complementar os 100% de conformidade automatizada WCAG 2.2 AA.

# Catálogo de Problemas — TPC Painel (Fechamento Final)

Resumo final: **10 de 11 problemas encontrados nas duas rodadas (Cliente + Admin) totalmente resolvidos** (`4/4 P1`, `5/5 P2`, `1/2 P3`). Resta apenas 1 item cosmético/legado de contrato (`ISS-008`, P3).

---

## Resolvidos (Validados em Build de Produção)

1. **[RESOLVIDO] ISS-001 (P1):** Erro `JSON.parse` no SSR e stall em `/servico/[id]/agendar` → guarda de resposta vazia em `apps/web/lib/api/server.ts` + redirect direto para `/garagem?add=1` (`agendar_ms: 3.038ms`).
2. **[RESOLVIDO] ISS-002 (P1):** `/legal/termos` e `/legal/privacidade` liberadas em `apps/web/middleware.ts` (`HTTP 200` públicas).
3. **[RESOLVIDO] ISS-003 (P1):** Redirect unauthenticated apontando para `/sign-in?redirect_url=...` interno (`middleware.ts`, `layout.tsx`, `.env.example`).
4. **[RESOLVIDO] ISS-004 & ISS-007 (P1/P2):** Redirects HTTP 307 no `middleware.ts` eliminaram `Rendered more hooks than during the previous render` (`0 page_errors` em toda a aplicação).
5. **[RESOLVIDO] ISS-005 (P2):** Grid responsivo e quebra de texto em `perfil/view.tsx` e `PerfilDadosForm.tsx` (`0` elementos cortados em `320px–2560px`).
6. **[RESOLVIDO] ISS-006 (P2):** Landmarks `<main>` em `ClientShell.tsx` / `AdminShell.tsx` e `<h1>` em `catalogo/presencial`, `catalogo/arquivo` e `perfil`.
7. **[RESOLVIDO] ISS-009 (P3):** Removido `priority` redundante de `_LOGO_TCP.png`, atualizado `typedRoutes: true` em `next.config.ts` e ajustados os 4 alvos de toque `< 24px` (`VER TUDO →`, `Adicionar carro`, `Trocar`, `Editar`) com `min-h-6` (`0` avisos de toque em mobile).
8. **[RESOLVIDO] ISS-010 (P2 — Admin A11y):** Adicionado `aria-label` no campo de busca de `apps/web/app/admin/usuarios/view.tsx` (`ADM-007: PASSOU` em 5/5 páginas admin).
9. **[RESOLVIDO] ISS-011 (P2 — Admin Mobile):** Adicionado `flex-wrap` nas barras de abas/ações em `apps/web/app/admin/leads/view.tsx` e `apps/web/app/admin/servicos/view.tsx` (`ADM-008: PASSOU` com `0` cortes de `320px` a `1440px`).

---

## Remanescente (P3 — Não-Bloqueador)

- **[ABERTO] ISS-008 (P3):** Inconsistência de chave no envelope JSON público (`GET /servicos` → `servicos`, `GET /pacotes` → `pacotes`, `GET /remap-services` → `services`). Preservado intencionalmente para não quebrar consumidores atuais; candidato a padronização em futura `v2`.

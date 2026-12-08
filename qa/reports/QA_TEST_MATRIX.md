# Matriz Completa de Testes de QA — TPC Painel (Final)

**Total de execuções automatizadas aprovadas:** `223 / 223 (100%)`
- Suíte E2E Cliente + API (`qa/run_audit.py`): **37/37 PASSOU**
- Suíte E2E Painel Admin (`qa/tests/functional/test_admin_e2e.py`): **8/8 PASSOU**
- Suíte de Regressão (`qa/tests/regression/test_qa_fixes.py`): **8/8 PASSOU**
- Suíte Cross-Browser (`qa/tests/regression/test_cross_browser.py`): **3/3 motores PASSOU** (Chromium `159`, Firefox `159`, WebKit `27.2`)
- Suíte Unitária/Integração Vitest (`pnpm test`): **167/167 PASSOU** (`97` `@tpc/lib` + `70` `@tpc/api`)

| ID | Funcionalidade | Cenário | Resultado esperado | Status | Evidência |
|---|---|---|---|---|---|
| NAV-001..007 | Navegação completa (pública + 12 rotas cliente + 404 + histórico) | Redirecionamento raiz, `/legal/*`, rotas privadas, 12 rotas logadas, 404, back/forward/query | 7/7 cenários sem erros JS | PASSOU | `QA_RESULTS.json`, `qa/screenshots/nav_*.png` |
| AUTH-001..004 | Autenticação Clerk (`/sign-in`, `/sign-up`, inválido, válido + reload) | Fluxos completo de login e persistência de sessão/JWT | 4/4 cenários aprovados | PASSOU | `QA_RESULTS.json`, `qa/screenshots/auth_*.png` |
| PERM-001..005 | Segurança & RBAC (401 sem JWT, JWT forjado, `X-Lead-Token`, `/admin` UI/API) | Bloqueio de acessos não autorizados e isolamento `CUSTOMER` vs `ADMIN` | 5/5 cenários aprovados (11/11 401; 5/5 403) | PASSOU | `QA_RESULTS.json`, `qa/screenshots/perm_04_admin_gate.png` |
| FUNC-001..007 | Fluxos Cliente (Dashboard, Catálogos Presencial/Arquivo, Agendar, Pacotes, Garagem CRUD, Perfil, Pedidos/Histórico) | Validação funcional ponta a ponta contra API/DB | 7/7 cenários aprovados | PASSOU | `QA_RESULTS.json`, `qa/screenshots/func_*.png` |
| RESP-001..005 | Responsividade Cliente (10 resoluções `320x568`–`2560x1080`) | Overflow horizontal, cortes e alvos de toque `>= 24px` | 0 overflow, 0 cortes, 0 alvos `< 24px` | PASSOU | `qa/screenshots/resp_*.png`, `reg_perfil_mobile_390x844.png` |
| A11Y-001..003 | Acessibilidade Cliente (WCAG 2.2 AA, teclado, `reduced-motion`) | `<main>`, `<h1>`, `lang`, labels, `alt`, `Tab`/`Shift+Tab`, `prefers-reduced-motion` | 3/3 cenários aprovados | PASSOU | `QA_RESULTS.json`, `qa/screenshots/a11y_*.png` |
| PERF-001..003 | Performance (API pública/privada + Web Vitals build produção) | Latência API + TTFB/FCP/Load em `next start` | TTFB `23–61ms`, FCP `52–92ms`, Load `< 500ms` | PASSOU | `QA_RESULTS.json` |
| INT-001..002 | Contrato de erro, CORS e resiliência a 500/offline | Erros uniformes `{ error }`, preflight `204`, simulação Playwright 500/abort | 2/2 cenários aprovados | PASSOU | `QA_RESULTS.json`, `qa/screenshots/int_02_simulated_500_garagem.png` |
| EXP-001 | Exploratório (9 rotas rápidas, XSS/especiais, hidratação) | Alternância rápida e payload `<img onerror=alert>` | 0 XSS, 0 `page_errors`, 0 erro hidratação | PASSOU | `qa/screenshots/exp_01_search_special_chars.png` |
| ADM-001 | Entrada e Shell `/admin` como `ADMIN` | Acessar `/admin` com usuário `ADMIN` | Redirect para `/admin/leads`, `0 page_errors` | PASSOU | `qa/reports/QA_ADMIN_RESULTS.json`, `adm_01_entry.png` |
| ADM-002 | Admin Leads (ingestão, idempotência, detalhe, arquivar) | `POST /leads` + replay + `/admin/leads` + `/admin/leads/[id]` + archive + cleanup | Ciclo completo aprovado | PASSOU | `qa/screenshots/adm_02_leads_list.png`, `adm_02b_lead_detail.png` |
| ADM-003 | Admin Usuários + Detalhe | `/admin/usuarios` e `/admin/usuarios/[id]` | Listagem e detalhe sem erros | PASSOU | `qa/screenshots/adm_03_usuarios_list.png`, `adm_03b_usuario_detail.png` |
| ADM-004 | Admin Serviços (Presencial + Arquivo) | APIs `/admin/services` + `/admin/remap-services` + troca de abas | 200 OK e abas funcionais | PASSOU | `qa/screenshots/adm_04_servicos.png`, `adm_04b_servicos_arquivo.png` |
| ADM-005 | Admin Pacotes | `/admin/pacotes` e `GET /admin/packages` | 200 OK e renderização limpa | PASSOU | `qa/screenshots/adm_05_pacotes.png` |
| ADM-006 | Admin Marketing (ciclo seguro de `DRAFT`) | Criar DRAFT → lista → detalhe → excluir DRAFT (sem enviar e-mail) | Ciclo completo sem disparo real | PASSOU | `qa/screenshots/adm_06_marketing.png`, `adm_06b_marketing_detail.png` |
| ADM-007 | Acessibilidade WCAG 2.2 AA do `/admin/*` | 5 telas admin (`<main>`, `<h1>`, labels, `alt`, botões) | 5/5 telas aprovadas | PASSOU | `qa/reports/QA_ADMIN_RESULTS.json` |
| ADM-008 | Responsividade e Estabilidade `/admin/*` | 5 telas × `320px–1440px` + `0 page_errors` | 0 overflow, 0 cortes, `0 page_errors` | PASSOU | `qa/reports/QA_ADMIN_RESULTS.json` |
| COMP-001..003 | Cross-Browser (Chromium `159`, Firefox `159`, WebKit `27.2`) | 9 checagens críticas (público, login, 4 rotas, mobile `375px`, `0 page_errors`) em cada motor | 3/3 motores aprovados (27/27 checagens) | PASSOU | `qa/reports/QA_CROSS_BROWSER.json`, `xbrowser_*_perfil_375.png` |
| REG-001..008 | Suíte de Regressão (`test_qa_fixes.py`) | Validar todos os problemas corrigidos | 8/8 aprovados | PASSOU | `qa/tests/regression/test_qa_fixes.py` |
| UNIT-001 | Testes Unitários & Integração (`pnpm test`) | `@tpc/lib` (97) + `@tpc/api` (70) | 167/167 aprovados | PASSOU | Output `turbo run test` (`7.9s`) |
| PAY-001 | Checkout Mercado Pago real | Fluxo financeiro real | Fora do escopo (MP desabilitado por diretriz) | NÃO APLICÁVEL | Decisão explícita do usuário |

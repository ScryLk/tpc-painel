# Suíte de QA Automatizado — TPC Painel

Suíte reutilizável de auditoria E2E, API, segurança, responsividade, acessibilidade e performance escrita em **Python + Playwright**, construída seguindo as diretrizes da skill `webapp-testing`.

## Estrutura

```text
qa/
├── fixtures/
│   └── config.py               # URLs, 10 viewports, autenticação via Clerk ticket e telemetria
├── tests/
│   ├── navigation/             # Rotas públicas/privadas, redirecionamentos, 404, histórico
│   ├── authentication/         # /sign-in, /sign-up, login inválido, login válido e persistência
│   ├── permissions/            # 401 sem JWT, JWT forjado, X-Lead-Token, RBAC CUSTOMER vs ADMIN
│   ├── functional/             # Dashboard, Catálogo Presencial/Arquivo, Pacotes, Garagem CRUD, Perfil, Pedidos
│   ├── responsive/             # 10 resoluções (320x568 a 2560x1080), overflow e alvos de toque
│   ├── accessibility/          # WCAG 2.2 AA automatizado, teclado (Tab/Shift+Tab), reduced-motion
│   ├── performance/            # Latência de API (pública + autenticada) e Web Vitals sintéticos
│   ├── integrations/           # Contrato de erro, CORS e simulação de falhas 500/offline
│   └── regression/             # Navegação rápida, caracteres especiais/XSS e erros de hidratação
├── screenshots/                # Evidências visuais capturadas em execução
├── traces/                     # Diretório reservado para Playwright traces
├── logs/                       # Resumo da última execução
├── reports/                    # Cópias dos relatórios QA_*
├── run_audit.py                # Orquestrador principal (gera QA_RESULTS.json)
├── requirements.txt
└── README.md
```

## 1. Instalação das Dependências

```bash
python3.12 -m venv qa/.venv
qa/.venv/bin/pip install -r qa/requirements.txt
qa/.venv/bin/playwright install chromium
# Opcional para testes cross-browser completos:
# qa/.venv/bin/playwright install firefox webkit
```

## 2. Configuração do Ambiente

Certifique-se de que:
1. O `.env` na raiz do projeto contém `CLERK_SECRET_KEY` (instância de desenvolvimento) e as URLs de banco/Redis válidas.
2. Os servidores estão ativos (ou use `scripts/with_server.py` da skill `webapp-testing`):
   - Web: `http://localhost:3010` (ou sobrescreva via `QA_WEB_URL`)
   - API: `http://127.0.0.1:3011` (ou sobrescreva via `QA_API_URL`)
3. Conta de teste autorizada no Clerk dev: `QA_CLERK_USER_ID` (padrão configurado em `qa/fixtures/config.py`). Os tickets são gerados dinamicamente em memória e **nunca** gravados em disco ou relatórios.

## 3. Execução

### Suíte completa
```bash
qa/.venv/bin/python qa/run_audit.py
```

### Usando `with_server.py` (subindo servidores automaticamente)
```bash
python3 ~/.gemini/config/skills/webapp-testing/scripts/with_server.py \
  --server "cd apps/api && pnpm --config.engine-strict=false dev" --port 3011 \
  --server "cd apps/web && pnpm --config.engine-strict=false exec next dev --port 3010" --port 3010 \
  -- qa/.venv/bin/python qa/run_audit.py
```

### Execução de módulos individuais
```bash
qa/.venv/bin/python -c "import sys; sys.path.insert(0,'qa'); from playwright.sync_api import sync_playwright; from tests.permissions.test_permissions import run_permission_tests; p=sync_playwright().start(); b=p.chromium.launch(); print(run_permission_tests(b)); b.close(); p.stop()"
```

## 4. Limpeza de Dados de Teste

- O teste `FUNC-005` (Garagem CRUD) cria um veículo temporário (`Golf GTI QA`, placa `QAA1B23`) e executa `DELETE /me/cars/:id` automaticamente ao final (inclusive em bloco `except`).
- Nenhum teste realiza compras reais no Mercado Pago, disparos reais de e-mail ou exclusões de conta.

## 5. Integração Futura com CI/CD (GitHub Actions)

Para integrar em `.github/workflows/` (não modificado nesta auditoria):
- Subir `postgres:16-alpine` e `redis:7-alpine` como `services:` no job.
- Rodar `pnpm build` + `pnpm start` (build de produção para métricas reais de performance).
- Configurar `CLERK_SECRET_KEY` (dev/staging) nos Secrets do repositório.
- Executar `qa/.venv/bin/python qa/run_audit.py` e publicar `qa/screenshots/` e `QA_RESULTS.json` como artifacts do workflow.

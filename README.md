# Painel de Workflows n8n

Mini-painel com BFF em Node/Express e frontend em Next.js 14 para monitorar em tempo real três workflows críticos em um ambiente n8n em modo fila com BullMQ. O projeto está preparado para execução local com Docker Compose ou implantação em plataformas como EasyPanel.

## Arquitetura

- **bff**: Backend for Frontend em TypeScript, que expõe as rotas REST `/running`, `/executions` e `/events`.
  - Autenticação no n8n via API Key (Bearer) e filtro automático para os workflows `GRAN`, `AUTORAIS` e `COMENTARIOS`.
  - Conexão com Redis/BullMQ para receber eventos de fila e retransmiti-los via Server-Sent Events.
  - Proxy para as rotas REST oficiais do n8n (`/rest/executions`, `/rest/executions-current`).
- **dashboard**: Frontend em Next.js 14 com Tailwind, shadcn/ui e Recharts.
  - Três cartões com status, progresso, duração e acesso ao histórico por workflow.
  - Gráfico de áreas empilhadas com o total de execuções de sucesso/erro dos últimos 14 dias.
  - Consumo de SSE para atualizações em tempo real com fallback de polling a cada 5 segundos.
- **n8n / BullMQ stack**: Serviços de apoio (n8n main, n8n worker, Redis e Postgres) parametrizados via arquivos `.env`.

## Pré-requisitos

- Docker 20.10+
- Docker Compose v2

## Configuração de variáveis de ambiente

> ⚠️ **Nunca** versione senhas, chaves ou a `N8N_ENCRYPTION_KEY` em repositórios públicos.

1. Copie os arquivos de exemplo e preencha com os valores fornecidos (ou aqueles do seu ambiente de produção):

   ```bash
   cp bff/.env.example bff/.env
   cp dashboard/.env.example dashboard/.env
   cp config/n8n/main.env.example config/n8n/main.env
   cp config/n8n/worker.env.example config/n8n/worker.env
   cp config/postgres.env.example config/postgres.env
   cp config/redis.env.example config/redis.env
   ```

2. Edite cada arquivo:

   - `bff/.env`
     - `N8N_BASE_URL=https://n8n.cursosdoportal.com.br`
     - `N8N_API_KEY=<token Bearer fornecido>`
     - `BULLMQ_REDIS_HOST=dados_redis`
     - `BULLMQ_REDIS_PASSWORD=<senha Redis>`
     - `FRONTEND_ORIGIN=http://localhost:3000`
     - `QUEUE_NAME=jobs` (padrão do n8n)
   - `dashboard/.env`
     - `NEXT_PUBLIC_API_BASE_URL=http://localhost:4000`
   - `config/n8n/*.env`
     - Utilize todas as variáveis listadas na solicitação, preenchendo `N8N_ENCRYPTION_KEY`, senhas de Postgres e Redis.
   - `config/postgres.env`
     - `POSTGRES_PASSWORD=<senha do Postgres>` (deve ser igual ao usado no n8n).
   - `config/redis.env`
     - `REDIS_PASSWORD=<senha do Redis>`.

## Execução local

```bash
docker compose up -d --build
```

Serviços disponíveis após o `up`:

- Dashboard: http://localhost:3000
- BFF: http://localhost:4000
- n8n (opcional, para conferência): http://localhost:5678

Para acompanhar logs:

```bash
docker compose logs -f bff
docker compose logs -f dashboard
```

Para interromper:

```bash
docker compose down
```

## Implantação em produção / EasyPanel

1. Configure volumes persistentes para Postgres, Redis e diretório `/home/node/.n8n`.
2. Crie os containers com as imagens oficiais (`n8nio/n8n:1.45.1`, `redis:7-alpine`, `postgres:15-alpine`) e utilize os mesmos arquivos de ambiente gerados acima.
3. Gere imagens do `bff` e do `dashboard` com `docker build` ou pipeline CI e publique em um registry.
4. No EasyPanel (ou similar), crie stacks com os serviços:
   - `bff`: expor porta 4000 internamente, apontar variável `FRONTEND_ORIGIN` para o domínio público do frontend.
   - `dashboard`: expor porta 3000 ou publicar via proxy/Nginx. Ajuste `NEXT_PUBLIC_API_BASE_URL` para apontar para o domínio público do BFF.
   - Configure um proxy (Nginx/Traefik) para expor 80/443, redirecionando `/api/*` para o BFF se desejar consolidar domínios.
5. Garanta certificados TLS válidos (Let's Encrypt ou outro) e habilite HTTPS nos domínios finais.

## Rotas expostas pelo BFF

- `GET /running` – Executa proxy de `/rest/executions-current` e retorna apenas os workflows monitorados.
- `GET /executions?status=success|error&limit=25&workflowId=` – Consolida histórico dos três workflows ou de um específico.
- `GET /events` – Stream SSE com eventos do WebSocket `/rest/push` e do BullMQ (`progress`, `completed`, `failed`).

## Desenvolvimento local sem Docker

1. Inicie Postgres, Redis e n8n manualmente (ou use `docker compose up` apenas para esses serviços).
2. `cd bff && npm install && npm run dev`
3. `cd dashboard && npm install && npm run dev`
4. Ajuste as variáveis dos `.env` para apontarem para os serviços locais.

## Testes

Este projeto não inclui suíte automática de testes. Utilize `npm run build` em cada pacote para verificar a tipagem/compilação:

```bash
cd bff && npm run build
cd dashboard && npm run build
```

## Troubleshooting

- Verifique as credenciais do Redis/Postgres sempre que o n8n não subir corretamente.
- Eventos SSE dependem do Redis (BullMQ). Certifique-se de que o worker está conectado e que `QUEUE_NAME` coincide com o utilizado pelo n8n (default `jobs`).
- Em produção, ajuste `FRONTEND_ORIGIN` para o domínio público do dashboard (ex.: `https://dashboard.seudominio.com`).

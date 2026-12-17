# Deltask: Arquitetura

> Fase 1. Status: **proposta, aguardando aprovação**. As decisões relevantes estão registradas em `docs/decisions/`.

## 1. Como a equipe chegou a esta proposta

Cada especialista analisou os requisitos de forma independente. Onde houve divergência, o Software Architect decidiu e registrou o motivo.

| Tema                         | Propostas                                                                                                                                                      | Decisão do Architect                                                                                                                                                                                                                                                  |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Estilo arquitetural          | Backend: MVC simples (controllers, services, repositories). Architect: Clean Architecture completa por módulo. AI: separar o motor de IA em um serviço Python. | **Modular Monolith em TypeScript, com camadas por módulo.** Domínio e aplicação ficam isolados; a infraestrutura entra por interfaces. Um serviço Python dobraria deploy, CI e contratos sem ganho para três especialistas e doze ferramentas (ADR-001, ADR-004).     |
| DDD                          | Database: modelo anêmico. Architect: DDD tático completo.                                                                                                      | **DDD leve.** Entidade `Task` com invariantes (transições de status, `completedAt`) e objetos de valor (`Priority`, `TaskStatus`, `DueDate`). Sem agregados complexos, eventos de domínio distribuídos ou CQRS, porque o domínio é pequeno.                           |
| Injeção de dependências      | Backend: tsyringe ou inversify. Reviewer: sem container.                                                                                                       | **Composition root manual** (`backend/src/container.ts`). É explícita, tipada e não depende de decorators ou reflect-metadata (ADR-002).                                                                                                                              |
| Contratos frontend ↔ backend | Frontend: tipos gerados do OpenAPI. Backend: Zod compartilhado.                                                                                                | **Pacote `shared/` com schemas Zod.** É a fonte única: o backend valida com eles, o frontend reutiliza nos formulários (React Hook Form) e o OpenAPI é gerado a partir deles com `zod-to-openapi` (ADR-003).                                                          |
| Sessão                       | Security: cookie de sessão. Frontend: JWT no localStorage.                                                                                                     | **Access JWT de 15 min em memória + refresh token rotativo em cookie `httpOnly`, `Secure` e `SameSite=Strict`**, com hash do refresh no banco. Evita roubo de token via XSS e permite revogação (ADR-005).                                                            |
| Framework de agentes         | AI: LangGraph ou Google ADK. Reviewer: Vercel AI SDK (multi-provedor). Architect: loop próprio.                                                                | **Loop de orquestração próprio atrás da interface `LlmProvider`**, com adaptadores Ollama, Gemini e Groq (ADR-004, ADR-009). Frameworks acoplam a um provedor (ADK) ou trazem abstração demais (LangGraph); o AI SDK depende de provider da comunidade para o Ollama. |
| Provedor de IA padrão        | AI: Gemini (melhor qualidade). Security: Ollama (privacidade). QA: Fake em todos os testes.                                                                    | **Ollama como padrão local, Gemini gratuito como padrão de nuvem, Groq opcional, Fake nos testes** (ADR-009). O plano gratuito do Gemini tem cota baixa e usa os dados para treino; o Ollama não tem custo nem cota.                                                  |
| Notificações                 | Backend: fila (BullMQ + Redis). Architect: job no próprio processo.                                                                                            | **Job in-process com `setInterval` + `pg_try_advisory_lock`** e `dedupeKey` único (ADR-010). Redis seria mais um serviço para instalar sem necessidade nesta escala.                                                                                                  |
| Activity Trace               | AI: o modelo descreve o que fez. Security: só fatos registrados pelo backend.                                                                                  | **Só fatos do backend com textos em template** (ADR-011). Não expõe raciocínio do modelo e não pode ser falsificado por ele.                                                                                                                                          |
| Tempo real                   | Frontend: WebSocket para o Kanban.                                                                                                                             | **Não na v1.** Usuário único: TanStack Query com invalidação após cada mutação basta.                                                                                                                                                                                 |

## 2. Visão de alto nível

```
┌───────────────────────── Navegador ─────────────────────────┐
│ React SPA (Vite)                                            │
│  pages → features (hooks TanStack Query) → services/api     │
│  Design System (Tailwind v4 tokens + shadcn/ui)             │
└───────────────▲──────────────────────────┬──────────────────┘
                │ JSON/HTTPS  (Bearer JWT + cookie refresh)
┌───────────────┴──────────────────────────▼──────────────────┐
│ Express 5 API  (Modular Monolith)                           │
│  middleware: helmet · cors · rate-limit · requestId · auth  │
│  + notifications (job in-process) · history                │
│  ┌────────┐ ┌────────┐ ┌──────────┐ ┌────────┐ ┌─────────┐  │
│  │ auth   │ │ users  │ │ tasks    │ │analytics│ │assistant│  │
│  └────────┘ └────────┘ └────▲─────┘ └───▲────┘ └───┬─────┘  │
│                             │ use cases │          │        │
│                             └───────────┴── tools ─┘        │
│  shared: errors · logger · clock · tz · pagination          │
│  infrastructure: Prisma · LLM adapters · crypto · scheduler │
└───────────────┬──────────────────────────┬──────────────────┘
                │                          │ HTTPS (chave só no servidor)
         ┌──────▼──────┐     ┌────────────▼─────────────┐
         │ PostgreSQL  │     │ AI Provider (LlmProvider) │
         └─────────────┘     │ Ollama (local) · Gemini   │
                             │ (gratuito) · Groq (opc.)  │
                             └──────────────────────────┘
```

**Princípio central da IA:** o módulo `assistant` não acessa o Prisma nem as tabelas de tarefas. Ele chama os **mesmos casos de uso** que os controllers REST (`CreateTaskUseCase` etc.). Assim, validação, autorização, histórico e regras de negócio são idênticos para humanos e para o agente, e as regras de IA ficam separadas das regras de negócio.

## 3. Camadas (dentro de cada módulo)

| Camada         | Pasta             | Pode depender de                        | Conteúdo                                                                     |
| -------------- | ----------------- | --------------------------------------- | ---------------------------------------------------------------------------- |
| Presentation   | `http/`           | application, `shared/`                  | Routers, controllers finos, mapeamento de DTO, Swagger                       |
| Application    | `application/`    | domain, portas (interfaces)             | Casos de uso, orquestração, autorização por dono                             |
| Domain         | `domain/`         | nada externo                            | Entidades, objetos de valor, regras, erros de domínio                        |
| Infrastructure | `infrastructure/` | domain, application (implementa portas) | Repositórios Prisma, adaptadores de LLM (Ollama, Gemini, Groq), bcrypt, jose |

As regras são verificadas por lint (`no-restricted-imports` com um padrão por camada): um módulo só importa o `index.ts` público de outro módulo, nunca os arquivos internos dele. O `eslint-plugin-boundaries` foi avaliado na Fase 2, mas a API dele mudou na v7 e uma regra nativa resolve o caso sem dependência extra.

## 4. Estrutura de pastas

Mudanças em relação à referência do prompt, com justificativa:

1. **npm workspaces** com `shared/`, para contratos únicos (ADR-003).
2. As camadas ficam **dentro de cada módulo**, não em pastas globais. Isso mantém alta coesão e permite extrair um módulo no futuro.
3. No frontend, `features/` concentra hooks, componentes e serviços de cada domínio. Pastas globais como `hooks/` e `services/` ficam só para o que é transversal.

```
deltask/
├── package.json                 # workspaces: frontend, backend, shared
├── docker-compose.yml           # postgres + api + web
├── .github/workflows/ci.yml     # lint · typecheck · test · build
├── shared/                      # @deltask/shared
│   └── src/
│       ├── schemas/             # auth.ts, task.ts, assistant.ts, dashboard.ts (Zod)
│       ├── enums.ts             # Priority, TaskStatus, MessageRole...
│       └── index.ts
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma
│   │   ├── migrations/
│   │   └── seed.ts              # usuário demo opcional (só em dev)
│   ├── prisma.config.ts
│   ├── src/
│   │   ├── server.ts            # bootstrap / listen
│   │   ├── app.ts               # createApp(deps): monta o Express (testável)
│   │   ├── container.ts         # composition root
│   │   ├── config/env.ts        # validação de env com Zod (falha no boot)
│   │   ├── middleware/          # auth, errorHandler, rateLimit, requestId, validate
│   │   ├── shared/
│   │   │   ├── errors/          # AppError, NotFoundError, ValidationError...
│   │   │   ├── time/            # Clock, TimezoneService, DateResolver
│   │   │   ├── logger.ts        # pino com redact
│   │   │   └── http/            # paginação, respostas padrão
│   │   ├── infrastructure/
│   │   │   ├── prisma/client.ts
│   │   │   ├── llm/             # OllamaProvider, GeminiProvider, GroqProvider, FakeLlmProvider, ProviderRegistry
│   │   │   ├── scheduler/       # IntervalScheduler com advisory lock (jobs in-process)
│   │   │   └── security/        # PasswordHasher (bcrypt), TokenService (jose)
│   │   ├── docs/openapi.ts      # registry zod-to-openapi + swagger-ui
│   │   └── modules/
│   │       ├── auth/            # register, login, refresh, logout
│   │       ├── users/           # perfil, senha, timezone
│   │       ├── tasks/
│   │       │   ├── domain/      # Task.ts, taskRules.ts, errors.ts
│   │       │   ├── application/ # createTask.ts, updateTask.ts, listTasks.ts, ...
│   │       │   ├── infrastructure/ # PrismaTaskRepository.ts, PrismaTaskHistoryRepository.ts
│   │       │   ├── http/        # tasks.routes.ts, tasks.controller.ts
│   │       │   └── index.ts     # API pública do módulo
│   │       ├── analytics/       # dashboard e produtividade (queries agregadas)
│   │       ├── notifications/   # geração (job + eventos de casos de uso), listagem, leitura
│   │       ├── history/         # leitura agregada: histórico de tarefas, execuções do agente
│   │       └── assistant/
│   │           ├── domain/      # PendingAction, ToolResult, AgentPolicy
│   │           ├── application/
│   │           │   ├── orchestrator/   # DeltaskOrchestrator, loop, guards
│   │           │   ├── specialists/    # taskAgent, planningAgent, priorityAgent
│   │           │   ├── tools/          # registry + 12 ferramentas (1 arquivo cada)
│   │           │   ├── ports/          # LlmProvider (interface), tipos neutros de mensagem
│   │           │   ├── quota/          # QuotaGuard, CircuitBreaker
│   │           │   ├── trace/          # TraceRecorder (AgentRun + AgentLog)
│   │           │   ├── context/        # ContextBuilder, summarizer, token budget
│   │           │   └── prompts/        # system prompts versionados
│   │           ├── infrastructure/     # repositórios de Conversation/Message/AgentLog
│   │           └── http/               # conversations, messages, confirmations
│   └── tests/
│       ├── unit/ · integration/ · e2e-api/ · ai-evals/
│       └── helpers/             # factories, testDb, fakeLlm
├── frontend/
│   └── src/
│       ├── app/                 # providers, router, queryClient
│       ├── styles/              # globals.css com @theme (tokens)
│       ├── components/
│       │   ├── ui/              # shadcn customizado (Button, Input, Dialog...)
│       │   └── common/          # PriorityBadge, StatusBadge, EmptyState...
│       ├── layouts/             # AppShell (Sidebar + Navbar), AuthLayout
│       ├── features/
│       │   ├── auth/  tasks/  kanban/  calendar/  dashboard/  assistant/
│       │   ├── notifications/  history/  settings/
│       │   │   └── (api.ts · hooks.ts · components/ · types.ts)
│       ├── pages/               # composição de rotas (finas)
│       ├── lib/                 # apiClient (fetch + refresh), cn, dates
│       ├── hooks/               # useMediaQuery, useTheme...
│       └── tests/
└── docs/
    ├── requirements.md · architecture.md · database.md · ai-agents.md
    ├── design-system.md · roadmap.md · security.md
    ├── ai-providers.md      # Ollama, Gemini, Groq: limites gratuitos, setup, hardware
    ├── api.md               # contratos (versão de planejamento; na Fase 2 passa a ser gerado do OpenAPI)
    └── decisions/ (ADRs)
```

## 5. Contratos da API (REST, prefixo `/api/v1`)

> A lista completa, com os endpoints novos (notificações, histórico, trace, preferências e provedores), está em [`api.md`](api.md). A tabela abaixo é o núcleo.

Formato de erro único (`application/problem+json`, RFC 9457):

```json
{
  "type": "https://deltask.dev/errors/validation",
  "title": "Validation failed",
  "status": 422,
  "code": "VALIDATION_ERROR",
  "requestId": "...",
  "errors": [{ "path": "title", "message": "Required" }]
}
```

| Método               | Rota                                     | Descrição                                                                                     |
| -------------------- | ---------------------------------------- | --------------------------------------------------------------------------------------------- |
| POST                 | `/auth/register`                         | Cadastro → 201 `{ user, accessToken }` + cookie de refresh                                    |
| POST                 | `/auth/login`                            | Login → 200 `{ user, accessToken }` + cookie de refresh                                       |
| POST                 | `/auth/refresh`                          | Rotaciona o refresh → `{ accessToken }`                                                       |
| POST                 | `/auth/logout`                           | Revoga o refresh → 204                                                                        |
| GET / PATCH / DELETE | `/users/me`                              | Perfil (nome, e-mail, timezone). Mudar o e-mail ou excluir a conta exige `currentPassword`    |
| PATCH                | `/users/me/password`                     | Troca de senha                                                                                |
| GET                  | `/calendar`                              | `?from=&to=` agrupado por dia no fuso do usuário (rota própria, sem colisão com `/tasks/:id`) |
| GET                  | `/tasks`                                 | `?status=&priority=&dueFrom=&dueTo=&overdue=&q=&sort=dueDate:asc&page=&pageSize=`             |
| POST                 | `/tasks`                                 | Criar                                                                                         |
| GET / PATCH / DELETE | `/tasks/:id`                             | Consultar, editar, excluir (soft)                                                             |
| PATCH                | `/tasks/:id/status`                      | Mudança de status + `position` (Kanban)                                                       |
| POST                 | `/tasks/:id/complete`                    | Atalho para concluir                                                                          |
| GET                  | `/tasks/:id/history`                     | Histórico                                                                                     |
| GET                  | `/dashboard/summary`                     | Contadores e distribuição                                                                     |
| GET                  | `/dashboard/productivity`                | `?range=7d\|30d`                                                                              |
| GET                  | `/dashboard/activity`                    | Atividade recente                                                                             |
| GET / POST           | `/assistant/conversations`               | Listar e criar                                                                                |
| PATCH / DELETE       | `/assistant/conversations/:id`           | Renomear e excluir                                                                            |
| GET                  | `/assistant/conversations/:id/messages`  | Mensagens visíveis (paginadas)                                                                |
| POST                 | `/assistant/conversations/:id/messages`  | Enviar mensagem → `{ message, actions[], pendingAction?, runId, provider }`                   |
| POST                 | `/assistant/pending-actions/:id/confirm` | Confirmar ação destrutiva                                                                     |
| POST                 | `/assistant/pending-actions/:id/reject`  | Recusar                                                                                       |

Swagger UI em `/api/docs` (desativado em produção, exceto com flag). Os códigos de status são padronizados: 400, 401, 404 (inclusive para recurso de outro usuário, para não vazar que ele existe), 409, 410 (ação pendente expirada), 422, 429, 502 e 503 (provedor de IA com erro ou indisponível) e 500.

## 6. Fluxo de uma requisição

`requestId → helmet → cors → rateLimit → json(limit 100kb) → auth → validate(zod) → controller → useCase → repository → errorHandler`

- O controller só traduz HTTP ↔ caso de uso. A regra de negócio fica no caso de uso e no domínio.
- Casos de uso recebem `ActorContext { userId, timezone, source: 'USER' | 'AGENT', conversationId? }`.
- As mutações de tarefa e o registro em `TaskHistory` acontecem na **mesma transação**.

## 7. Frontend

- **Estado do servidor:** TanStack Query, com query keys centralizadas (`taskKeys.list(filters)`). Mutações invalidam lista, Kanban, calendário e dashboard.
- **Estado de UI:** React local ou context (tema, sidebar). Sem Redux.
- **Formulários:** React Hook Form + `zodResolver` com os schemas de `@deltask/shared`.
- **Rotas:** React Router no modo SPA, com `ProtectedRoute` e lazy loading por página.
- **API client:** `fetch` com wrapper tipado. Em 401, tenta `/auth/refresh` uma vez (com fila para requisições concorrentes, coordenada entre abas pela Web Locks API) e, se falhar, faz logout.
- **Sem regra de negócio em componentes:** a lógica fica em hooks de feature e em funções puras testáveis (ex.: `groupTasksByDay`).

## 8. Segurança (resumo; o documento completo é [`security.md`](security.md))

| Ameaça                                 | Controle                                                                                                                                                                                                                                                                                                                                                                                       |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Acesso a dados de outro usuário (BOLA) | `userId` sempre do token; repositórios exigem `userId`; 404 para recurso alheio; testes de isolamento em todos os endpoints e ferramentas                                                                                                                                                                                                                                                      |
| SQL Injection                          | Prisma com queries parametrizadas; `$queryRaw` só com tagged templates; nunca SQL gerado pelo LLM                                                                                                                                                                                                                                                                                              |
| XSS                                    | React escapa por padrão; Markdown do chat renderizado com `react-markdown` sem HTML bruto; CSP via helmet                                                                                                                                                                                                                                                                                      |
| CSRF                                   | Access token em header (não em cookie). O cookie de refresh usa `SameSite=Strict`, path `/api/v1/auth`, e há checagem de `Origin`. Por isso a API é sempre servida **no mesmo site** do frontend (proxy `/api` do Vite em dev; reverse proxy em produção) e o CORS aceita só a origem exata, com `credentials: true`                                                                           |
| Força bruta                            | Rate limit global (300 req/15 min por IP), no login (5 tentativas/15 min por IP+e-mail) e no assistente (10 mensagens/min por usuário)                                                                                                                                                                                                                                                         |
| Segredos                               | `.env` fora do Git, `.env.example` sem valores, validação no boot. `pino.redact` com caminhos explícitos: `req.headers.authorization`, `req.headers.cookie`, `res.headers["set-cookie"]`, `req.body.password`, `req.body.currentPassword`, `req.body.newPassword`, `*.accessToken`, `*.refreshToken`, `*.apiKey`. Conteúdo do chat e argumentos de ferramentas nunca são logados em nível info |
| Senhas                                 | bcrypt com custo 12; nunca retornadas nem logadas                                                                                                                                                                                                                                                                                                                                              |
| Prompt injection                       | Ver `security.md` §5 e `ai-agents.md` §9                                                                                                                                                                                                                                                                                                                                                       |
| Dependências                           | `npm audit` no CI e Dependabot                                                                                                                                                                                                                                                                                                                                                                 |

## 9. Escalabilidade e evolução

- A API é stateless (JWT), então escala horizontalmente. O rate limit usa memória na v1 e fica atrás de uma interface para trocar por Redis quando houver mais de uma instância.
- O `assistant` pode virar serviço separado no futuro: ele já conversa com `tasks` apenas pela API pública do módulo.
- Novos provedores de LLM entram implementando `LlmProvider`.
- O job de notificações usa advisory lock no Postgres, então várias instâncias não geram notificações em dobro.
- Os contadores de cota ficam em memória na v1 (uma instância). Com várias instâncias, passam para uma tabela ou Redis atrás da mesma interface.

## 10. Stack e versões

Versões consultadas no npm em 17/12/2026. Antes do scaffold, o Architect confirma compatibilidade.

| Área      | Escolha                                                                                                                                                                      | Observação                                                                                                                          |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Runtime   | Node.js 26 LTS                                                                                                                                                               |                                                                                                                                     |
| Linguagem | TypeScript                                                                                                                                                                   | O TS 7 (compilador nativo) é o `latest`. Se typescript-eslint ou tsx ainda não o suportarem, **fixamos a 6.x** e registramos em ADR |
| Front     | React 19, Vite 8, Tailwind 4 (CSS-first `@theme`), shadcn/ui CLI 4, React Router 8, TanStack Query 5, RHF 7, Zod 4, lucide-react, @dnd-kit/core 6, date-fns 4 + @date-fns/tz | `@dnd-kit/core` está estável mas sem releases recentes. O sucessor ainda é pré-1.0, por isso fica a 6.x                             |
| Back      | Express 5, Prisma **7.10.x** com `@prisma/adapter-pg`, PostgreSQL 17, jose (JWT), bcrypt, helmet, express-rate-limit, cors, pino, zod-to-openapi, swagger-ui-express         | O Prisma 8 ainda é RC; fica fora da v1 (ADR-006)                                                                                    |
| IA        | `@google/genai` (Gemini); `fetch` nativo para Ollama (`/api/chat`) e Groq (endpoint compatível com OpenAI)                                                                   | Provedor e modelo por env (ADR-009). Sem SDK pago                                                                                   |
| Jobs      | `setInterval` + `pg_try_advisory_lock`                                                                                                                                       | Sem Redis na v1 (ADR-010)                                                                                                           |
| Testes    | Vitest 5, Supertest, Testing Library, MSW, Postgres real via Docker para integração                                                                                          |                                                                                                                                     |
| Qualidade | ESLint 10 (flat config), Prettier, Husky + lint-staged, GitHub Actions                                                                                                       |                                                                                                                                     |

# Deltask: Modelo de dados

> Fase 1. Status: **proposta, aguardando aprovação**. Responsável: Database Engineer, com revisão de Security e Architect.

## 1. Decisões principais

| Decisão                                                                                | Motivo                                                                                                                                                                                           |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| IDs `uuid` v7 (`@default(uuid(7))`, gerados pelo Prisma)                               | Não expõem contagem nem são sequenciais e adivinháveis. O v7 é ordenável por tempo, o que ajuda os índices B-tree                                                                                |
| Datas em `timestamptz` (UTC); fuso em `User.timezone` (IANA)                           | RN-14. A conversão é feita na borda (API e UI)                                                                                                                                                   |
| Enums nativos do Postgres via Prisma                                                   | Integridade no banco além do Zod (RN-04/05)                                                                                                                                                      |
| Soft delete em `Task` (`deletedAt`)                                                    | Permite desfazer e mantém o histórico enquanto a tarefa existe. O `RetentionJob` remove fisicamente após 30 dias e o `TaskHistory` vai junto (decisão consciente; o `AgentLog` fica, só com IDs) |
| `completedAt` em `Task`                                                                | Métricas de produtividade sem varrer o histórico                                                                                                                                                 |
| `position` em `Task`                                                                   | Ordem no Kanban (RF-KAN-03). Novas tarefas recebem `max(position)+1024` na coluna; mover usa o ponto médio; quando o intervalo fica menor que 1e-6, a coluna é renumerada                        |
| `dueHasTime` em `Task`                                                                 | Distingue "dia inteiro" de "data e hora" (RF-TASK-08). Dia inteiro é gravado como 12:00 UTC da data e lido como data local, então não muda de dia se o fuso mudar                                |
| Nomes de tabela e coluna                                                               | Mantemos o padrão do Prisma (PascalCase/camelCase); o SQL manual usa identificadores entre aspas                                                                                                 |
| Tabelas novas: `RefreshToken`, `PendingAction`, `LlmUsage`, `AgentRun`, `Notification` | Sessão revogável (ADR-005), confirmação de ações destrutivas (RN-08/09), medição de uso e cotas gratuitas por provedor (RNF-04), AI Activity Trace (ADR-011) e notificações internas (ADR-010)   |
| Preferências em `User` (`theme`, `aiProvider`, `dueSoonHours`)                         | Configurações (RF-SET). São poucas colunas 1:1, então não justificam tabela própria                                                                                                              |
| `AgentLog` vira o **passo** do trace (`runId`, `agent`, `stepType`, `summary`)         | Mantém os campos pedidos no briefing e evita duplicar dados entre log e trace. `toolName` fica opcional porque passos como INTENT e RESPONSE não têm ferramenta                                  |
| `Message` com `toolCallId`, `toolArgs` e `metadata`                                    | Reconstruir a sequência de function calling. Cada `function_call` é uma linha ASSISTANT e cada `function_call_output` uma linha TOOL, o que suporta chamadas paralelas                           |
| `Conversation.summary`                                                                 | Compactação de contexto (ver `ai-agents.md` §5)                                                                                                                                                  |
| `TaskHistory.source` (USER ou AGENT)                                                   | RN-13: distinguir ações do agente                                                                                                                                                                |
| `AgentLog.taskId` com `onDelete: SetNull`                                              | O log de auditoria sobrevive à exclusão da tarefa                                                                                                                                                |

## 2. Diagrama (ER)

```
User 1───* Task 1───* TaskHistory
 │  │        └───* Notification *───1 User
 │  └──* AgentRun 1───* AgentLog (passos do trace)
 │  │          ╲
 │  │           ╲(0..1) AgentLog *───1 Conversation
 │  └──* Conversation 1───* Message
 │  └──* RefreshToken
 │  └──* PendingAction *───1 Conversation
 └──* LlmUsage
```

## 3. Schema Prisma (proposta)

```prisma
generator client {
  provider = "prisma-client"
  output   = "../src/generated/prisma"
}

datasource db {
  provider = "postgresql"
}

enum TaskPriority {
  LOW
  MEDIUM
  HIGH
  URGENT
}
enum TaskStatus {
  PENDING
  IN_PROGRESS
  COMPLETED
  CANCELLED
}
enum ChangeSource {
  USER
  AGENT
}
enum TaskAction {
  CREATED
  UPDATED
  STATUS_CHANGED
  COMPLETED
  REOPENED
  DELETED
  RESTORED
}
enum MessageRole {
  USER
  ASSISTANT
  TOOL
  SYSTEM
}
enum ExecutionStatus {
  SUCCESS
  FAILED
  REJECTED
  PENDING_CONFIRMATION
}
enum PendingActionStatus {
  PENDING
  CONFIRMED
  REJECTED
  EXPIRED
  EXECUTED
  FAILED
}
enum ThemePreference {
  SYSTEM
  LIGHT
  DARK
}
enum AgentName {
  ORCHESTRATOR
  TASK
  PLANNING
  PRIORITY
  USER
}
enum StepType {
  INTENT
  DELEGATION
  TOOL_CALL
  VALIDATION_ERROR
  CONFIRMATION_REQUESTED
  CONFIRMED
  REJECTED
  EXPIRED
  EXECUTION
  PROVIDER_FALLBACK
  QUOTA_EXCEEDED
  RESPONSE
  ERROR
}
enum RunStatus {
  RUNNING
  COMPLETED
  AWAITING_CONFIRMATION
  FAILED
}
enum NotificationType {
  DUE_SOON
  OVERDUE
  COMPLETED
  AGENT_ACTION
}
enum AiProviderId {
  OLLAMA
  GEMINI
  GROQ
}

model User {
  id           String   @id @default(uuid(7)) @db.Uuid
  name         String   @db.VarChar(100)
  email        String   @unique @db.VarChar(254)   // minúsculas (CHECK no SQL)
  passwordHash String   @db.VarChar(100)            // bcrypt; nunca a senha
  timezone     String   @default("America/Sao_Paulo") @db.VarChar(64)
  theme        ThemePreference @default(SYSTEM)
  aiProvider   AiProviderId?             // null = padrão do servidor; validado contra os provedores configurados
  dueSoonHours Int      @default(24)       // antecedência do aviso "vence em breve" (1 a 168)
  createdAt    DateTime @default(now()) @db.Timestamptz(3)
  updatedAt    DateTime @updatedAt @db.Timestamptz(3)

  tasks          Task[]
  taskHistory    TaskHistory[]
  conversations  Conversation[]
  agentLogs      AgentLog[]
  refreshTokens  RefreshToken[]
  pendingActions PendingAction[]
  llmUsage       LlmUsage[]
  agentRuns      AgentRun[]
  notifications  Notification[]
}

model Task {
  id          String       @id @default(uuid(7)) @db.Uuid
  userId      String       @db.Uuid
  title       String       @db.VarChar(200)
  description String?      @db.Text
  priority    TaskPriority @default(MEDIUM)
  status      TaskStatus   @default(PENDING)
  dueDate     DateTime?    @db.Timestamptz(3)
  dueHasTime  Boolean      @default(false)
  position    Float        @default(0)
  idempotencyKey String?   @db.VarChar(100)  // header Idempotency-Key (REST) ou runId+hash dos args (agente)
  completedAt DateTime?    @db.Timestamptz(3)
  deletedAt   DateTime?    @db.Timestamptz(3)
  createdAt   DateTime     @default(now()) @db.Timestamptz(3)
  updatedAt   DateTime     @updatedAt @db.Timestamptz(3)

  user          User           @relation(fields: [userId], references: [id], onDelete: Cascade)
  history       TaskHistory[]
  agentLogs     AgentLog[]
  notifications Notification[]

  // Kanban: só o índice parcial task_active_kanban (SQL), para não duplicar
  @@unique([userId, idempotencyKey])    // RN-16: repetição não duplica (NULLs não colidem)
  @@index([userId, dueDate])            // calendário, atrasadas, filtros de data
  @@index([userId, priority])
  @@index([userId, updatedAt(sort: Desc)])
  @@index([userId, completedAt])        // produtividade
}

model TaskHistory {
  id           String       @id @default(uuid(7)) @db.Uuid
  taskId       String       @db.Uuid
  userId       String       @db.Uuid
  action       TaskAction
  source       ChangeSource @default(USER)
  previousData Json?
  newData      Json?
  createdAt    DateTime     @default(now()) @db.Timestamptz(3)

  task Task @relation(fields: [taskId], references: [id], onDelete: Cascade)
  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([taskId, createdAt(sort: Desc)])
  @@index([userId, createdAt(sort: Desc)])  // atividade recente (também cobre a FK userId)
}

model Conversation {
  id                  String    @id @default(uuid(7)) @db.Uuid
  userId              String    @db.Uuid
  title               String    @default("Nova conversa") @db.VarChar(120)
  summary             String?   @db.Text   // resumo das mensagens antigas
  summarizedUntil     DateTime? @db.Timestamptz(3)
  createdAt           DateTime  @default(now()) @db.Timestamptz(3)
  updatedAt           DateTime  @updatedAt @db.Timestamptz(3)

  user           User            @relation(fields: [userId], references: [id], onDelete: Cascade)
  messages       Message[]
  agentLogs      AgentLog[]
  pendingActions PendingAction[]
  llmUsage       LlmUsage[]
  agentRuns      AgentRun[]

  @@index([userId, updatedAt(sort: Desc)])
}

model Message {
  id             String      @id @default(uuid(7)) @db.Uuid
  conversationId String      @db.Uuid
  role           MessageRole
  content        String      @default("") @db.Text
  toolName       String?     @db.VarChar(64)
  toolCallId     String?     @db.VarChar(100)
  toolArgs       Json?
  metadata       Json?       // ações executadas, pendingActionId, modelo
  createdAt      DateTime    @default(now()) @db.Timestamptz(3)

  conversation Conversation @relation(fields: [conversationId], references: [id], onDelete: Cascade)

  @@index([conversationId, createdAt])
}

model AgentRun {                       // uma execução = uma mensagem do usuário ao assistente
  id             String    @id @default(uuid(7)) @db.Uuid
  userId         String    @db.Uuid
  conversationId String?   @db.Uuid
  provider       AiProviderId
  model          String    @db.VarChar(64)
  status         RunStatus @default(RUNNING)
  llmCalls       Int       @default(0)
  inputTokens    Int       @default(0)
  outputTokens   Int       @default(0)
  errorCode      String?   @db.VarChar(64)
  startedAt      DateTime  @default(now()) @db.Timestamptz(3)
  finishedAt     DateTime? @db.Timestamptz(3)

  user           User            @relation(fields: [userId], references: [id], onDelete: Cascade)
  conversation   Conversation?   @relation(fields: [conversationId], references: [id], onDelete: SetNull)
  steps          AgentLog[]
  llmUsage       LlmUsage[]
  pendingActions PendingAction[]

  @@index([userId, startedAt(sort: Desc)])
  @@index([conversationId])
}

model AgentLog {                       // passo do AI Activity Trace e registro de auditoria
  id              String          @id @default(uuid(7)) @db.Uuid
  userId          String          @db.Uuid
  runId           String?         @db.Uuid     // null só para confirmações fora de uma execução
  conversationId  String?         @db.Uuid
  taskId          String?         @db.Uuid
  stepIndex       Int             @default(0)
  agent           AgentName
  stepType        StepType
  toolName        String?         @db.VarChar(64)
  summary         String          @db.VarChar(300)  // texto de template, nunca raciocínio do modelo
  inputData       Json?            // só IDs, enums, datas e texto truncado em 200 chars; máx. 8 KB
  outputData      Json?            // só IDs, contagens e summary; máx. 8 KB
  executionStatus ExecutionStatus
  errorCode       String?         @db.VarChar(64)
  durationMs      Int?
  createdAt       DateTime        @default(now()) @db.Timestamptz(3)

  user         User          @relation(fields: [userId], references: [id], onDelete: Cascade)
  run          AgentRun?     @relation(fields: [runId], references: [id], onDelete: Cascade)
  conversation Conversation? @relation(fields: [conversationId], references: [id], onDelete: SetNull)
  task         Task?         @relation(fields: [taskId], references: [id], onDelete: SetNull)

  @@index([runId, stepIndex])
  @@index([userId, createdAt(sort: Desc)])
  @@index([conversationId])
}

model Notification {
  id        String           @id @default(uuid(7)) @db.Uuid
  userId    String           @db.Uuid
  taskId    String?          @db.Uuid
  type      NotificationType
  title     String           @db.VarChar(200)
  body      String?          @db.VarChar(500)
  dedupeKey String           @db.VarChar(160)  // DUE_SOON|OVERDUE:<taskId>:<dueDate ISO> · COMPLETED:<taskId>:<completedAt ISO> · AGENT_ACTION:<agentLogId>
  readAt    DateTime?        @db.Timestamptz(3)
  createdAt DateTime         @default(now()) @db.Timestamptz(3)

  user User  @relation(fields: [userId], references: [id], onDelete: Cascade)
  task Task? @relation(fields: [taskId], references: [id], onDelete: Cascade)

  @@unique([userId, dedupeKey])
  @@index([userId, readAt, createdAt(sort: Desc)])
}

model PendingAction {
  id             String              @id @default(uuid(7)) @db.Uuid
  userId         String              @db.Uuid
  conversationId String              @db.Uuid
  runId          String?             @db.Uuid    // execução que originou a ação; o confirm grava passos nela
  toolName       String              @db.VarChar(64)
  args           Json                // argumentos validados + updatedAt de cada alvo; no createTaskPlan, o plano completo (sem nova chamada ao LLM)
  preview        Json                // o que será afetado (títulos, contagem)
  status         PendingActionStatus @default(PENDING)
  expiresAt      DateTime            @db.Timestamptz(3)
  resolvedAt     DateTime?           @db.Timestamptz(3)
  createdAt      DateTime            @default(now()) @db.Timestamptz(3)

  user         User         @relation(fields: [userId], references: [id], onDelete: Cascade)
  conversation Conversation @relation(fields: [conversationId], references: [id], onDelete: Cascade)
  run          AgentRun?    @relation(fields: [runId], references: [id], onDelete: SetNull)

  @@index([userId, status])
  @@index([conversationId])
}

model RefreshToken {
  id         String    @id @default(uuid(7)) @db.Uuid
  userId     String    @db.Uuid
  tokenHash  String    @unique @db.VarChar(128)  // SHA-256; nunca o token
  familyId   String    @db.Uuid                  // detecção de reuso
  rotatedAt  DateTime? @db.Timestamptz(3)        // quando foi trocado por um sucessor (janela de 30 s)
  replacedById String? @db.Uuid                  // sucessor, para auditoria da família
  expiresAt  DateTime  @db.Timestamptz(3)
  revokedAt  DateTime? @db.Timestamptz(3)
  createdAt  DateTime  @default(now()) @db.Timestamptz(3)

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId])
  @@index([familyId])
}

model LlmUsage {                       // uma linha por chamada ao provedor (cotas e métricas, sem custo em dinheiro)
  id             String   @id @default(uuid(7)) @db.Uuid
  userId         String   @db.Uuid
  runId          String?  @db.Uuid
  conversationId String?  @db.Uuid
  provider       AiProviderId
  model          String   @db.VarChar(64)
  purpose        String   @db.VarChar(16)   // route | orchestrate | plan | justify | summarize
  inputTokens    Int
  outputTokens   Int
  latencyMs      Int
  status         String   @db.VarChar(16)   // ok | rate_limited | error | timeout
  createdAt      DateTime @default(now()) @db.Timestamptz(3)

  user         User          @relation(fields: [userId], references: [id], onDelete: Cascade)
  run          AgentRun?     @relation(fields: [runId], references: [id], onDelete: SetNull)
  conversation Conversation? @relation(fields: [conversationId], references: [id], onDelete: SetNull)

  @@index([provider, createdAt])           // QuotaGuard (RPD/TPM do provedor, global)
  @@index([userId, createdAt])             // cota por usuário
  @@index([conversationId])
}
```

## 4. Constraints adicionais (migration SQL manual)

O Prisma não expressa estas regras no schema, então elas entram em uma migration SQL escrita à mão:

```sql
ALTER TABLE "User" ADD CONSTRAINT user_email_lower CHECK ("email" = lower("email"));
ALTER TABLE "User" ADD CONSTRAINT user_due_soon_range CHECK ("dueSoonHours" BETWEEN 1 AND 168);
ALTER TABLE "Task" ADD CONSTRAINT task_title_not_blank CHECK (length(btrim("title")) > 0);
ALTER TABLE "Task" ADD CONSTRAINT task_completed_consistency
  CHECK (("status" = 'COMPLETED') = ("completedAt" IS NOT NULL));

-- Busca sem diferenciar maiúsculas e acentos (RF-TASK-04)
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE FUNCTION f_unaccent(text) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
  AS $$ SELECT public.unaccent('public.unaccent'::regdictionary, $1) $$;
CREATE INDEX task_search_trgm ON "Task" USING gin
  (f_unaccent(lower("title" || ' ' || coalesce("description", ''))) gin_trgm_ops);

-- Tarefas ativas (ignoram excluídas)
CREATE INDEX task_active_due    ON "Task" ("userId", "dueDate")            WHERE "deletedAt" IS NULL;
CREATE INDEX task_active_kanban ON "Task" ("userId", "status", "position") WHERE "deletedAt" IS NULL;
```

A busca usa `$queryRaw` (tagged template) com a mesma expressão do índice.

## 5. Consultas críticas e desempenho

| Consulta            | Estratégia                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lista com filtros   | `WHERE "userId" = $1 AND "deletedAt" IS NULL [...]`, paginação por offset (v1, `pageSize` ≤ 100)                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Atrasadas           | `"status" IN ('PENDING','IN_PROGRESS') AND (("dueHasTime" AND "dueDate" < now()) OR (NOT "dueHasTime" AND ("dueDate" AT TIME ZONE 'UTC')::date < (now() AT TIME ZONE $tz)::date))`, usando o índice parcial `task_active_due`. Tarefa de dia inteiro só fica atrasada a partir da meia-noite seguinte no fuso do usuário (ADR-008). A regra fica em dois helpers que andam juntos e têm testes: `overdueWhere` (filtro do Prisma, para listas, dashboard, ferramentas e job de notificações) e `isOverdue` (campo da resposta), ambos no módulo `tasks` |
| Dashboard summary   | Um único `groupBy(status)` + contagem de atrasadas + `groupBy(priority)`, executados em paralelo                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Produtividade       | `$queryRaw` (tagged template) com `date_trunc('day', "completedAt" AT TIME ZONE $tz)`                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Contexto do chat    | Últimas N mensagens por `("conversationId", "createdAt")`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Calendário          | Tarefas com hora: agrupadas pela data no fuso do usuário. Tarefas de dia inteiro: agrupadas pela data UTC gravada, sem conversão                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Job de notificações | A cada 5 min: tarefas abertas com `dueDate` entre agora e agora + `dueSoonHours`, e atrasadas, via `task_active_due`. Ignora `deletedAt`. Insere com `ON CONFLICT ("userId", "dedupeKey") DO NOTHING`                                                                                                                                                                                                                                                                                                                                                   |
| Cota do provedor    | `count(*)` e `sum(tokens)` em `LlmUsage` por `(provider, createdAt)` só no boot; depois, contadores em memória                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Trace               | `AgentLog` por `(runId, stepIndex)`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |

Meta: com 10 mil tarefas por usuário, cada consulta abaixo de 50 ms. Validado na Fase 5 com `npm run bench -w backend` (seed de 5 × 10 mil tarefas, p95 por endpoint e `EXPLAIN ANALYZE`): todos os endpoints ficaram abaixo da meta.

## 6. Transações e integridade

- Mutação de tarefa + `TaskHistory` (+ `AgentLog` quando a origem for o agente) ficam em `prisma.$transaction`.
- Operações em lote do agente (`reorganizeTasks`, `createTaskPlan`) rodam numa única transação: tudo ou nada.
- A confirmação de `PendingAction` **revalida** antes de executar: `toolName` na allowlist, `args` com o mesmo schema Zod e dono. Depois roda numa transação: atualização condicional (`WHERE status = 'PENDING' AND "expiresAt" > now() AND "userId" = $sub`) para evitar execução dupla, e checagem do `updatedAt` de cada tarefa alvo. Se algo mudou desde a prévia, retorna 409 e o usuário pede de novo.
- Recusar (`reject`) também usa atualização condicional. Uma nova `PendingAction` na mesma conversa marca as anteriores ainda pendentes como `EXPIRED`, então só existe um cartão ativo por conversa. Confirmar grava os passos `CONFIRMED` e `EXECUTION` na execução de origem (`runId`).
- **Retenção:** `AgentRun`/`AgentLog`, `LlmUsage` e `PendingAction` resolvidas são apagadas após 90 dias; notificações lidas após 30 dias. O `RetentionJob` (`backend/src/jobs`) roda uma vez por dia; cada módulo apaga só as próprias tabelas.
- **Idempotência (RN-16):** `Task.idempotencyKey` com unicidade por usuário: o header `Idempotency-Key` no REST e `runId + hash dos argumentos` no agente. Uma repetição (ou corrida) devolve a tarefa já criada. Notificações usam `dedupeKey` único. A confirmação de `PendingAction` usa atualização condicional de status, então dois cliques não executam duas vezes.
- Exclusão de usuário propaga em cascata (direito ao esquecimento). O `AgentLog` sai junto com o usuário.

## 7. Migrations e seed

- `prisma migrate dev` em desenvolvimento e `prisma migrate deploy` no CI e em produção. Migrations versionadas no Git.
- Seed **apenas em desenvolvimento**, com um usuário demo e tarefas de exemplo marcadas como dados de demonstração. Nenhum dado fictício alimenta funcionalidades em produção.
- Os testes de integração usam um banco Postgres isolado (`deltask_test`), recriado com `migrate reset` por suíte.

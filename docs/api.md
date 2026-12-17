# Deltask: Contratos da API

> Fase 1. Status: **proposta, aguardando aprovação**. Na Fase 2 este arquivo passa a ser gerado a partir dos schemas Zod (`@deltask/shared` → OpenAPI 3.1), e o Swagger UI fica em `/api/docs` (só em desenvolvimento).

## 1. Convenções

- Prefixo `/api/v1`. JSON em UTF-8. Datas em ISO 8601 com offset; datas de dia inteiro em `YYYY-MM-DD`.
- Autenticação: `Authorization: Bearer <accessToken>` em todas as rotas, exceto `register`, `login` e `refresh`.
- Paginação: `?page=1&pageSize=20` (máx. 100) → `{ items, page, pageSize, total }`.
- Erros no formato RFC 9457 (`application/problem+json`):

```json
{
  "type": "https://deltask.dev/errors/validation",
  "title": "Validation failed",
  "status": 422,
  "code": "VALIDATION_ERROR",
  "requestId": "01J...",
  "errors": [{ "path": "title", "message": "Obrigatório" }]
}
```

| Status    | Quando                                                                                |
| --------- | ------------------------------------------------------------------------------------- |
| 400       | JSON malformado                                                                       |
| 401       | Sem token, token inválido ou expirado                                                 |
| 404       | Não existe **ou** pertence a outro usuário                                            |
| 409       | Conflito: e-mail em uso, transição de status inválida, tarefa alterada desde a prévia |
| 410       | `PendingAction` expirada                                                              |
| 422       | Validação (Zod)                                                                       |
| 429       | Rate limit ou cota de IA (`code: AI_QUOTA_EXCEEDED`, com `retryAt`)                   |
| 502 / 503 | Provedor de IA com erro / indisponível (`code: AI_PROVIDER_UNAVAILABLE`)              |

## 2. Autenticação e usuário

| Método | Rota                    | Corpo                                                                                             | Resposta                                                                            |
| ------ | ----------------------- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| POST   | `/auth/register`        | `{ name, email, password, timezone? }`                                                            | 201 `{ user, accessToken }` + cookie de refresh                                     |
| POST   | `/auth/login`           | `{ email, password }`                                                                             | 200 `{ user, accessToken }` + cookie                                                |
| POST   | `/auth/refresh`         | (cookie)                                                                                          | 200 `{ accessToken }` + cookie novo                                                 |
| POST   | `/auth/logout`          | (cookie)                                                                                          | 204                                                                                 |
| GET    | `/users/me`             |                                                                                                   | `User`: `{ id, name, email, timezone, theme, aiProvider, dueSoonHours, createdAt }` |
| PATCH  | `/users/me`             | `{ name?, email?, timezone?, currentPassword? }` (e-mail exige senha: 422 sem ela, 403 se errada) | `User`                                                                              |
| PATCH  | `/users/me/preferences` | `{ theme?, aiProvider?, dueSoonHours? }`                                                          | `User`                                                                              |
| PATCH  | `/users/me/password`    | `{ currentPassword, newPassword }`                                                                | 200 `{ accessToken }` + cookie novo (revoga todas as sessões e abre uma nova)       |
| DELETE | `/users/me`             | `{ currentPassword }`                                                                             | 204                                                                                 |

## 3. Tarefas

| Método | Rota                  | Descrição                                                                                                                                                                                                |
| ------ | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/tasks`              | `?status=&priority=&dueFrom=&dueTo=&overdue=true&q=&sort=dueDate:asc&page=&pageSize=`. `status` e `priority` aceitam vários valores separados por vírgula; `dueFrom`/`dueTo` são dias no fuso do usuário |
| POST   | `/tasks`              | `{ title, description?, priority?, status?, dueDate? }` → 201. Aceita `Idempotency-Key`: repetir devolve a mesma tarefa com 200 e `Idempotent-Replayed: true`                                            |
| GET    | `/tasks/:id`          | Detalhe                                                                                                                                                                                                  |
| PATCH  | `/tasks/:id`          | Campos parciais; `null` limpa `description` e `dueDate`                                                                                                                                                  |
| DELETE | `/tasks/:id`          | Soft delete → 204                                                                                                                                                                                        |
| PATCH  | `/tasks/:id/status`   | `{ status, position? }` (Kanban). Sem `position`, a tarefa vai para o fim da coluna; mover dentro da coluna não entra no histórico                                                                       |
| POST   | `/tasks/:id/complete` | Atalho idempotente                                                                                                                                                                                       |
| GET    | `/tasks/:id/history`  | `{ items: [{ action, source, previousData, newData, createdAt }] }`, mais recente primeiro                                                                                                               |
| GET    | `/calendar`           | `?from=&to=` (até 62 dias) → `{ days: { "2026-12-21": Task[] } }` no fuso do usuário                                                                                                                     |

Formato de `Task`:

```json
{
  "id": "…",
  "title": "Estudar Node.js",
  "description": null,
  "priority": "MEDIUM",
  "status": "PENDING",
  "dueDate": "2026-12-18",
  "dueHasTime": false,
  "isOverdue": false,
  "position": 1024,
  "completedAt": null,
  "createdAt": "…",
  "updatedAt": "…"
}
```

## 4. Dashboard

| Método | Rota                      | Resposta                                                                                                   |
| ------ | ------------------------- | ---------------------------------------------------------------------------------------------------------- |
| GET    | `/dashboard/summary`      | `{ total, pending, inProgress, completed, cancelled, overdue, byPriority: { LOW, MEDIUM, HIGH, URGENT } }` |
| GET    | `/dashboard/productivity` | `?range=7d\|30d` → `{ completedPerDay: [{ date, count }], onTimeRate, streakDays }`                        |
| GET    | `/dashboard/activity`     | `{ items }` com os últimos 10 eventos do histórico (tarefas e agente), com `taskTitle`                     |
| GET    | `/dashboard/upcoming`     | `{ items: Task[] }`: abertas que vencem de hoje até daqui a 7 dias, sem as atrasadas (máx. 20)             |

## 5. Notificações

| Método | Rota                      | Descrição                                                                                  |
| ------ | ------------------------- | ------------------------------------------------------------------------------------------ |
| GET    | `/notifications`          | `?unread=true&page=&pageSize=` (máx. 50) → `{ items, page, pageSize, total, unreadCount }` |
| POST   | `/notifications/:id/read` | 204, idempotente; 404 se for de outro usuário                                              |
| POST   | `/notifications/read-all` | 204                                                                                        |

## 6. Histórico

| Método | Rota                  | Descrição                                                                                                                  |
| ------ | --------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/history/tasks`      | Todas as alterações em tarefas do usuário: `?source=USER\|AGENT&from=&to=&page=`                                           |
| GET    | `/assistant/runs`     | Execuções do agente: `?status=&from=&to=&page=` → `{ id, startedAt, status, provider, model, llmCalls, firstUserMessage }` |
| GET    | `/assistant/runs/:id` | Trace completo: `{ run, steps: [{ stepIndex, agent, stepType, toolName, status, summary, durationMs, createdAt }] }`       |

## 7. Assistente

| Método         | Rota                                     | Descrição                                                                                                                                                                                                                                                          |
| -------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| GET            | `/assistant/providers`                   | Provedores configurados no servidor: `[{ id, model, available, supportsTools, isDefault, privacyNote, quotaToday: { used, limit } }]`. Nunca expõe chaves nem URLs                                                                                                 |
| GET / POST     | `/assistant/conversations`               | Listar (`?q=` busca por título) e criar                                                                                                                                                                                                                            |
| PATCH / DELETE | `/assistant/conversations/:id`           | Renomear e excluir                                                                                                                                                                                                                                                 |
| GET            | `/assistant/conversations/:id/messages`  | Mensagens visíveis, paginadas: USER e ASSISTANT com texto (as linhas que só carregam chamadas de ferramenta ficam de fora), cada uma com `actions`, `runId` e, quando houver, `pendingAction` com o status atual, para reconstruir o cartão ao recarregar a página |
| POST           | `/assistant/conversations/:id/messages`  | `{ content }` → resposta abaixo                                                                                                                                                                                                                                    |
| POST           | `/assistant/pending-actions/:id/confirm` | Executa a ação → `{ result, runId }`                                                                                                                                                                                                                               |
| POST           | `/assistant/pending-actions/:id/reject`  | 204                                                                                                                                                                                                                                                                |

Resposta de `POST …/messages`:

```json
{
  "message": {
    "id": "…",
    "role": "ASSISTANT",
    "content": "Criei a tarefa **Estudar Node.js** para amanhã (18/12).",
    "createdAt": "…"
  },
  "actions": [{ "type": "TASK_CREATED", "taskId": "…", "label": "Estudar Node.js · amanhã" }],
  "pendingAction": null,
  "runId": "…",
  "provider": { "id": "ollama", "model": "qwen3.5:9b", "fallbackUsed": false }
}
```

Com confirmação pendente:

```json
"pendingAction": { "id": "…", "toolName": "deleteTask", "expiresAt": "…",
  "preview": { "summary": "Excluir 1 tarefa", "tasks": [{ "id": "…", "title": "Escrever documentação" }] } }
```

### Geração de notificações (ADR-010)

- **Concluída:** gerada na mesma transação da conclusão, com `dedupeKey = COMPLETED:<taskId>:<completedAt>`.
- **Vence em breve** e **Atrasada:** um job no próprio backend roda a cada `NOTIFICATION_JOB_INTERVAL_MINUTES` (padrão 5), protegido por `pg_try_advisory_xact_lock`, e insere com `ON CONFLICT DO NOTHING`.
  - "Vence em breve" vale para tarefas abertas cujo prazo cai dentro de `dueSoonHours` (padrão 24 h).
  - "Atrasada" só sai para prazos vencidos nos últimos 7 dias, para não inundar quem volta depois de muito tempo.
  - O prazo de uma tarefa de dia inteiro é a meia-noite seguinte no fuso do usuário.
- **Ação do agente:** entra na Fase 4.

# Deltask: Requisitos

> Fase 1 (Discovery). Status: **proposta, aguardando aprovação**.
> Responsáveis: Software Architect (consolidação), Backend, Frontend/UX, AI, Database, Security, QA.

## 1. Visão do produto

O Deltask é uma plataforma de gerenciamento de tarefas. O usuário pode organizar o trabalho manualmente (lista, Kanban, calendário) ou conversar com o **Deltask AI**, um agente que transforma linguagem natural em operações reais e autorizadas no sistema.

**Público-alvo:** profissionais e estudantes que gerenciam tarefas pessoais. Na v1 não há colaboração entre usuários: cada usuário só vê os próprios dados.

**Objetivo secundário:** servir como peça de portfólio que mostre engenharia Full Stack, LLMs, Function Calling e orquestração de agentes com qualidade de produção.

## 2. Escopo

### Dentro do escopo (v1)

- Autenticação (cadastro, login, logout, perfil, alteração de dados, fuso horário).
- CRUD de tarefas com filtros, busca, ordenação e histórico de alterações.
- Dashboard com indicadores calculados a partir de dados reais.
- Kanban com arrastar e soltar sincronizado com o backend.
- Calendário com visões mensal e semanal.
- Assistente de IA com orquestrador, três especialistas internos (Task, Planning, Priority), 12 ferramentas, memória persistente, confirmação de operações destrutivas, auditoria e **AI Activity Trace**.
- **Camada AI Provider** com Ollama (local), Gemini (plano gratuito) e Groq (opcional), sem nenhuma API paga obrigatória.
- **Notificações internas** (vence em breve, atrasada, concluída, ação do agente), sem serviço externo.
- **Histórico** (alterações em tarefas, execuções do agente, conversas) e **Configurações** (perfil, fuso, tema, provedor de IA).
- Dark mode e light mode, layout responsivo, acessibilidade WCAG 2.2 AA.
- Testes automatizados, Swagger, ADRs e documentação.

### Fora do escopo (v1), registrado para o futuro

- Times, compartilhamento de tarefas e permissões por papel.
- Subtarefas hierárquicas. Na v1, o Planning Agent cria tarefas independentes com prefixo comum no título; o plano completo fica em `PendingAction.args` e o trace registra a execução.
- Tags e projetos como entidades. Avaliar na v2.
- Notificações por e-mail, push ou WebSocket, e integração com Google Calendar.
- Busca semântica com embeddings na memória do assistente (avaliar na v2).
- Chave de API informada pelo próprio usuário na interface. Na v1 as chaves ficam só no `.env` do servidor.
- OAuth social (Google/GitHub).
- Streaming de tokens no chat. Avaliado na Fase 5 e adiado para a v2 (ADR-015); a v1 responde por requisição.
- Deploy público. A v1 entrega execução local com Docker Compose. Uma hospedagem gratuita pode ser avaliada na Fase 6, com a sua aprovação.

## 3. Requisitos funcionais

### RF-AUTH: Autenticação e perfil

| ID         | Requisito                                                                                                                                                                         |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RF-AUTH-01 | Cadastro com nome, e-mail único (normalizado em minúsculas), senha (8 a 72 bytes, com letra e número; o limite de 72 é o do bcrypt) e fuso horário IANA (padrão: o do navegador). |
| RF-AUTH-02 | Login por e-mail e senha. Retorna um access token JWT de curta duração (15 min) e define um refresh token em cookie `httpOnly`.                                                   |
| RF-AUTH-03 | Renovação de sessão via `POST /auth/refresh`, com rotação do refresh token.                                                                                                       |
| RF-AUTH-04 | Logout revoga o refresh token no servidor.                                                                                                                                        |
| RF-AUTH-05 | Consultar e editar o perfil (nome, e-mail, fuso horário). Trocar o e-mail exige a senha atual.                                                                                    |
| RF-AUTH-06 | Trocar a senha exigindo a senha atual. A troca revoga as demais sessões.                                                                                                          |
| RF-AUTH-07 | Rotas protegidas no frontend e middleware de autenticação no backend.                                                                                                             |
| RF-AUTH-08 | Excluir a própria conta (`DELETE /users/me`, com senha), apagando todos os dados em cascata.                                                                                      |

### RF-TASK: Tarefas

| ID         | Requisito                                                                                                                                                                                                                                           |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RF-TASK-01 | Criar tarefa: título obrigatório (1 a 200 caracteres); descrição opcional (até 5.000); prioridade (LOW, MEDIUM, HIGH ou URGENT; padrão MEDIUM); status (PENDING, IN_PROGRESS, COMPLETED ou CANCELLED; padrão PENDING); data de vencimento opcional. |
| RF-TASK-02 | Editar e excluir tarefa. A exclusão é _soft delete_ e fica registrada no histórico. Na v1 não há restauração pela UI; tarefas excluídas são removidas fisicamente após 30 dias, junto com o histórico delas.                                        |
| RF-TASK-03 | Consultar uma tarefa por ID (somente do próprio usuário; caso contrário, 404).                                                                                                                                                                      |
| RF-TASK-04 | Listar com filtros (status, prioridade, intervalo de vencimento, atrasadas), busca textual em título e descrição, sem diferenciar maiúsculas nem acentos, ordenação (vencimento, prioridade, criação, atualização) e paginação.                     |
| RF-TASK-05 | Marcar como concluída preenche `completedAt`. Reabrir limpa o campo.                                                                                                                                                                                |
| RF-TASK-06 | Histórico de alterações por tarefa (quem, quando, o quê, antes/depois, origem USER ou AGENT).                                                                                                                                                       |
| RF-TASK-07 | Uma tarefa está **atrasada** quando o status é PENDING ou IN_PROGRESS, ela não foi excluída e: com hora, `dueDate < agora`; de dia inteiro, a data já passou no fuso do usuário (fica atrasada a partir da meia-noite seguinte).                    |
| RF-TASK-08 | Vencimento pode ser só data (dia inteiro) ou data e hora. Tarefas de dia inteiro continuam no mesmo dia mesmo se o usuário mudar de fuso.                                                                                                           |

**Transições de status** (uma única regra de domínio, `Task.changeStatus`, usada por `PATCH /tasks/:id`, `PATCH /tasks/:id/status`, `POST /tasks/:id/complete` e pelas ferramentas):

| De \ Para   | PENDING                        | IN_PROGRESS                    | COMPLETED | CANCELLED |
| ----------- | ------------------------------ | ------------------------------ | --------- | --------- |
| PENDING     |                                | ✅                             | ✅        | ✅        |
| IN_PROGRESS | ✅                             |                                | ✅        | ✅        |
| COMPLETED   | ✅ reabre, limpa `completedAt` | ✅ reabre, limpa `completedAt` |           | ❌        |
| CANCELLED   | ✅ reativa                     | ❌                             | ❌        |           |

Ir para COMPLETED preenche `completedAt`. Transições ❌ retornam 409 `INVALID_STATUS_TRANSITION`.

### RF-DASH: Dashboard

| ID         | Requisito                                                                                                                                            |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| RF-DASH-01 | Totais: tarefas totais, pendentes, em andamento, concluídas e atrasadas.                                                                             |
| RF-DASH-02 | Distribuição por prioridade (tarefas abertas).                                                                                                       |
| RF-DASH-03 | Atividade recente: últimos 10 eventos de histórico, incluindo ações do agente.                                                                       |
| RF-DASH-04 | Produtividade: concluídas por dia nos últimos 7 e 30 dias, taxa de conclusão no prazo e sequência de dias com conclusões, sempre no fuso do usuário. |
| RF-DASH-06 | Próximos prazos: tarefas abertas que vencem nos próximos 7 dias.                                                                                     |
| RF-DASH-05 | Todos os números saem de consultas agregadas no backend. Nenhum valor é fictício.                                                                    |

### RF-KANBAN

| ID        | Requisito                                                                                                 |
| --------- | --------------------------------------------------------------------------------------------------------- |
| RF-KAN-01 | Quatro colunas mapeadas aos status.                                                                       |
| RF-KAN-02 | Arrastar entre colunas faz `PATCH /tasks/:id/status` com atualização otimista e rollback em caso de erro. |
| RF-KAN-03 | Ordem dentro da coluna persistida (campo `position`).                                                     |
| RF-KAN-04 | Mover por teclado (acessibilidade).                                                                       |

### RF-CAL: Calendário

| ID        | Requisito                                                                            |
| --------- | ------------------------------------------------------------------------------------ |
| RF-CAL-01 | Visões mensal e semanal, com tarefas posicionadas pelo `dueDate` no fuso do usuário. |
| RF-CAL-02 | Selecionar uma data lista as tarefas daquele dia.                                    |
| RF-CAL-03 | Tarefas atrasadas com destaque visual (cor e ícone, nunca só cor).                   |
| RF-CAL-04 | Clicar em uma tarefa abre o painel de detalhes.                                      |

### RF-AI: Assistente

| ID       | Requisito                                                                                                                                                          |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| RF-AI-01 | Chat com histórico persistido por conversa; criar, listar, renomear e excluir conversas.                                                                           |
| RF-AI-02 | Entender pedidos em português (e inglês) e executar as 12 ferramentas definidas em `ai-agents.md`.                                                                 |
| RF-AI-03 | Pedir esclarecimento quando faltar campo obrigatório ou a data for ambígua.                                                                                        |
| RF-AI-04 | Exigir confirmação explícita, por meio de um cartão de confirmação na UI, antes de excluir ou de qualquer alteração em lote.                                       |
| RF-AI-05 | Responder com base no resultado real das ferramentas e informar falhas.                                                                                            |
| RF-AI-06 | Justificar sugestões de prioridade e de reorganização.                                                                                                             |
| RF-AI-07 | Registrar cada execução de ferramenta em `AgentLog`.                                                                                                               |
| RF-AI-08 | Mostrar na UI quais ações o agente executou (chips "Tarefa criada", com link).                                                                                     |
| RF-AI-09 | Ao final de cada operação, invalidar o cache do frontend para que Kanban, lista e dashboard reflitam as mudanças.                                                  |
| RF-AI-10 | Funcionar com Ollama, Gemini ou Groq, escolhidos por variável de ambiente, sem mudar regras de negócio nem agentes (`ai-providers.md`).                            |
| RF-AI-11 | Verificar se o modelo configurado suporta function calling e mostrar o status do provedor em Configurações.                                                        |
| RF-AI-12 | Respeitar as cotas gratuitas: contar requisições e tokens por provedor, usar o fallback configurado e avisar quando a cota acabar.                                 |
| RF-AI-13 | AI Activity Trace: para cada resposta, mostrar agente, etapa, ferramenta, status, resultado e horário, sem expor raciocínio interno do modelo (`ai-agents.md` §7). |
| RF-AI-14 | Usar as últimas conversas como contexto resumido e permitir iniciar uma conversa nova.                                                                             |

### RF-NOTIF: Notificações internas

| ID          | Requisito                                                                                                                                                            |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RF-NOTIF-01 | Gerar notificações para tarefas que vencem dentro de `dueSoonHours` (padrão 24 h), tarefas que ficaram atrasadas, tarefas concluídas e ações executadas pelo agente. |
| RF-NOTIF-02 | Sem duplicatas: cada evento gera no máximo uma notificação (`dedupeKey`).                                                                                            |
| RF-NOTIF-03 | Sino na barra superior com contador de não lidas, lista, marcar como lida e marcar todas. Atualização por polling a cada 60 s.                                       |
| RF-NOTIF-04 | Nenhum serviço externo pago ou de terceiros.                                                                                                                         |

### RF-HIST: Histórico

| ID         | Requisito                                                                                                                                                                                                        |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RF-HIST-01 | Página Histórico com abas: **Tarefas** (todas as alterações, com origem USER ou AGENT), **Agente** (execuções com o trace, ferramentas, resultados e falhas) e **Conversas** (anteriores, com busca por título). |
| RF-HIST-02 | Filtros por período, origem e status de execução; paginação.                                                                                                                                                     |

### RF-SET: Configurações

| ID        | Requisito                                                                                                                                                                          |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RF-SET-01 | Editar perfil, fuso horário e senha (RF-AUTH).                                                                                                                                     |
| RF-SET-02 | Escolher tema (sistema, claro, escuro), persistido no perfil.                                                                                                                      |
| RF-SET-03 | Escolher a antecedência do aviso de vencimento.                                                                                                                                    |
| RF-SET-04 | Escolher o provedor de IA entre os configurados no servidor e ver: modelo, status (suporte a ferramentas, online), uso de hoje e aviso de privacidade do plano gratuito do Gemini. |

### Exemplos do briefing (critério de aceitação do assistente)

1. "Crie uma tarefa para estudar Node.js amanhã." → `createTask`
2. "Quais são minhas tarefas atrasadas?" → `getOverdueTasks`
3. "Organize minhas tarefas desta semana." → `getTasksByDate` + `reorganizeTasks` (confirmação)
4. "Quais são minhas atividades mais urgentes?" → `getTasksByPriority` / `listTasks`
5. "Divida meu projeto em tarefas menores." → pergunta qual projeto e prazo → `createTaskPlan` (confirmação)
6. "Marque a tarefa de documentação como concluída." → `listTasks(query)` + `completeTask`
7. "Adie minha tarefa de estudar React para segunda-feira." → `listTasks(query)` + `updateTask`
8. "Faça um resumo da minha produtividade." → `getTaskSummary`

## 4. Regras de negócio (rastreáveis)

| RN    | Regra                                               | Onde é garantida                                                                                                                                                                             |
| ----- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RN-01 | Toda tarefa pertence a um usuário autenticado       | FK `userId NOT NULL`; o `userId` vem sempre do token, nunca do corpo da requisição                                                                                                           |
| RN-02 | Isolamento entre usuários                           | Todo repositório filtra por `userId`; testes de isolamento obrigatórios                                                                                                                      |
| RN-03 | Título obrigatório                                  | Zod + `NOT NULL` + `CHECK (length(trim(title)) > 0)`                                                                                                                                         |
| RN-04 | Prioridade válida                                   | Enum do Postgres + Zod                                                                                                                                                                       |
| RN-05 | Status válido (e transição permitida)               | Enum do Postgres + Zod + tabela de transições (RF-TASK)                                                                                                                                      |
| RN-06 | O agente não cria tarefa sem os campos obrigatórios | Schema estrito da ferramenta + validação Zod no backend                                                                                                                                      |
| RN-07 | Datas ambíguas geram pergunta                       | Instrução de sistema + `DateResolver` que devolve `AMBIGUOUS_DATE`                                                                                                                           |
| RN-08 | Confirmação antes de excluir                        | Fluxo de `PendingAction` (ver `ai-agents.md` §6)                                                                                                                                             |
| RN-09 | Alterações em lote exigem autorização               | Mesmo fluxo de `PendingAction`; no máximo 1 tarefa alterada por turno sem confirmação; limite de 20 itens por lote                                                                           |
| RN-10 | O agente só confirma após sucesso do backend        | A resposta é gerada a partir do `ToolResult` real                                                                                                                                            |
| RN-11 | O agente informa falhas                             | `ToolResult { ok: false, error }` volta ao LLM; a UI mostra o estado de erro                                                                                                                 |
| RN-12 | Sugestões de prioridade justificadas                | Campo `rationale` obrigatório no retorno do Priority Agent                                                                                                                                   |
| RN-13 | Ações do agente registradas                         | `AgentLog` + `TaskHistory.source = AGENT`                                                                                                                                                    |
| RN-14 | Datas no fuso do usuário                            | `User.timezone` (IANA), armazenamento em UTC, conversão com `@date-fns/tz`                                                                                                                   |
| RN-15 | Nenhuma operação além das permissões do usuário     | `ToolContext` com o `userId` do token; o LLM nunca informa `userId`                                                                                                                          |
| RN-16 | Operações repetidas não duplicam dados              | Chave de idempotência em `createTask` do agente, `dedupeKey` em notificações, confirmação de `PendingAction` com atualização condicional, header `Idempotency-Key` opcional em `POST /tasks` |
| RN-17 | Transações quando necessário                        | Mutação + `TaskHistory` + `AgentLog` + `Notification` na mesma transação; lotes do agente em transação única (`database.md` §6)                                                              |

## 5. Requisitos não funcionais

| ID     | Categoria        | Meta                                                                                                                                                                                                                                                                |
| ------ | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RNF-01 | Desempenho       | p95 < 200 ms nos endpoints CRUD com 10 mil tarefas por usuário; chat: p95 < 8 s com Gemini ou Groq e com Ollama em GPU de 8 GB; em CPU, até 90 s (aviso na UI); prazo máximo de 180 s por mensagem                                                                  |
| RNF-02 | Segurança        | OWASP ASVS nível 1, OWASP Top 10 para APIs e OWASP Top 10 para LLMs (ver `security.md`)                                                                                                                                                                             |
| RNF-03 | Disponibilidade  | Falhas do provedor de IA não derrubam o resto do app (degradação graciosa)                                                                                                                                                                                          |
| RNF-04 | Custo            | **Zero custo obrigatório.** Desenvolvimento, testes e demo local rodam com Ollama; Gemini e Groq só no plano gratuito. Cotas locais por provedor e por usuário, no máximo 5 iterações de ferramentas por mensagem. Nenhum teste automatizado chama um provedor real |
| RNF-12 | Hardware         | O assistente funciona localmente em uma máquina com 16 GB de RAM (lento sem GPU) e confortavelmente com GPU de 8 GB (`ai-providers.md` §6)                                                                                                                          |
| RNF-05 | Manutenibilidade | Módulos com fronteiras explícitas; ESLint sem erros; sem `any` não justificado                                                                                                                                                                                      |
| RNF-06 | Testabilidade    | Cobertura ≥ 80% em domínio e aplicação; nenhum teste depende do LLM real                                                                                                                                                                                            |
| RNF-07 | Acessibilidade   | WCAG 2.2 AA: contraste, foco visível, navegação por teclado, `prefers-reduced-motion`                                                                                                                                                                               |
| RNF-08 | Responsividade   | Breakpoints a partir de 360 px; Kanban com rolagem horizontal e snap no celular                                                                                                                                                                                     |
| RNF-09 | Observabilidade  | Logs estruturados (pino) com `requestId`, sem segredos nem senhas                                                                                                                                                                                                   |
| RNF-10 | Portabilidade    | `docker compose up` sobe Postgres, backend e frontend localmente                                                                                                                                                                                                    |
| RNF-11 | i18n             | Interface em pt-BR na v1, com strings centralizadas para facilitar o en-US                                                                                                                                                                                          |

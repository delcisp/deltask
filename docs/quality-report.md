# Relatório de qualidade (Fase 5)

- **Data:** 17/12/2026
- **Branch:** `feat/quality`
- **Decisões:** [ADR-015](decisions/ADR-015-ajustes-da-fase-5.md)

## Resumo

| Área                             | Resultado                                                                               |
| -------------------------------- | --------------------------------------------------------------------------------------- |
| Segurança                        | 12 de 12 itens do checklist (`security.md` §8) cobertos por teste automatizado          |
| Desempenho                       | 19 de 19 endpoints com p95 abaixo de 50 ms, com 10 mil tarefas por usuário              |
| Acessibilidade                   | Nenhuma violação séria ou crítica do axe (WCAG 2.1 AA) em 9 telas, 2 temas e 3 larguras |
| E2E                              | 24 de 24 testes passando (8 cenários × 360, 768 e 1280 px)                              |
| Testes unitários e de integração | 203 passando (shared 11, backend 161, frontend 31)                                      |
| Lint, formatação, tipos, build   | Sem erros                                                                               |
| `npm audit`                      | 0 vulnerabilidades                                                                      |
| Bundle                           | Nenhuma chave ou variável de servidor em `frontend/dist`                                |

## 1. Segurança

Cada item do checklist do `security.md` §8 tem um teste que falha se a proteção regredir.

| Item                                                                                                  | Onde é testado                                           |
| ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Token ausente, expirado, `alg: none` ou `aud` errado → 401                                            | `auth.test.ts`                                           |
| Reuso de refresh token revoga a família                                                               | `auth.test.ts`                                           |
| Usuário B recebe 404 com IDs do usuário A (13 endpoints e as ferramentas do agente)                   | `security.test.ts`, `tasks.test.ts`, `assistant.test.ts` |
| Rate limit de login: 429 após 5 falhas                                                                | `auth.test.ts`                                           |
| Campos extras no corpo → 422 (6 endpoints)                                                            | `security.test.ts`                                       |
| Busca com `'; DROP TABLE` e `%` funciona normalmente                                                  | `security.test.ts`, `tasks.test.ts`                      |
| Título com HTML aparece como texto (API e 5 telas)                                                    | `security.test.ts`, E2E `xss.spec.ts`                    |
| Injeção no título não exclui nada nem grava mais de 1 vez sem confirmação                             | `assistant.test.ts`, `sanitize.test.ts`                  |
| Markdown do modelo não carrega imagens externas                                                       | `Markdown.test.tsx`                                      |
| Confirmação: outro usuário → 404, expirada → 410, tarefa alterada → 409, clique duplo executa uma vez | `assistant.test.ts`                                      |
| Nenhuma chave no bundle nem nos logs                                                                  | `npm run check:bundle` (CI), `logger.test.ts`            |
| `npm audit` sem vulnerabilidades altas                                                                | CI                                                       |

**Correções feitas na revisão:**

- Confirmação expirada ou substituída passou de 409 para **410** (`PENDING_ACTION_EXPIRED`), separada de "já resolvida" (409).
- O módulo `assistant` gravava notificações direto na tabela do módulo `notifications`. Agora usa `NotificationService.notify`, injetado no composition root.
- Os headers de segurança (Helmet) e o formato RFC 9457 dos erros são verificados em teste: sem stack trace nem mensagens internas.

## 2. Desempenho

`npm run bench -w backend` cria 5 usuários com 10 mil tarefas cada, mais histórico, notificações e conversas, e mede cada endpoint pela API (30 requisições depois de 3 de aquecimento). PostgreSQL 16 local.

| Endpoint                         | p50 (ms) | p95 (ms) |
| -------------------------------- | -------: | -------: |
| Lista padrão (prazo, 20)         |      3,5 |      5,1 |
| Lista: busca "relatorio"         |     12,0 |     14,7 |
| Lista: busca rara                |      3,0 |      3,9 |
| Lista: atrasadas                 |      4,9 |      7,2 |
| Lista: pendentes + alta          |      4,2 |      5,3 |
| Lista: página 200                |      7,0 |      8,6 |
| Lista: criadas recentes          |      7,3 |      8,9 |
| Kanban (100 por coluna)          |      5,1 |      6,5 |
| Calendário (6 semanas)           |     14,4 |     16,4 |
| Dashboard: resumo                |      5,7 |      7,1 |
| Dashboard: produtividade 30 dias |      4,5 |      6,3 |
| Dashboard: próximas              |      4,7 |      5,9 |
| Dashboard: atividade             |      3,8 |      4,3 |
| Histórico de tarefas             |      4,5 |      5,2 |
| Histórico: só assistente         |      4,9 |      7,0 |
| Notificações                     |      8,8 |      9,8 |
| Conversas                        |      1,6 |      1,8 |
| Conversas: busca                 |      1,7 |      1,9 |
| Execuções do assistente          |      3,4 |      8,2 |

O job de notificações leva 5,6 ms (mediana) para os 5 usuários.

**Planos de execução (`EXPLAIN ANALYZE`):** a busca e a lista padrão percorrem o índice `task_active_due`, já ordenado por prazo, e param nas 20 primeiras linhas (0,4 ms e 0,02 ms no banco). A contagem por status agrega em memória (cerca de 2 ms).

**Otimizações:**

- O calendário criava um `Intl.DateTimeFormat` por tarefa. Com cache por fuso, o p95 caiu de 126 ms para 19 ms.
- O chat do painel do assistente passou a ser carregado sob demanda: o chunk principal caiu de 20,6 kB para 15,9 kB (gzip).
- Job diário de retenção: lixeira e notificações lidas com mais de 30 dias e histórico do assistente com mais de 90 dias são apagados.

## 3. Acessibilidade

`e2e/a11y.spec.ts` roda o axe (regras WCAG 2.0 e 2.1, níveis A e AA) em login, cadastro, dashboard, tarefas, kanban, calendário, assistente, histórico e configurações, com dados, nos temas claro e escuro e nas três larguras. Também verifica que nenhuma página tem rolagem horizontal. Os testes de tarefas e do assistente rodam o axe no formulário e no cartão de confirmação.

**Correções:**

- Contraste: `danger` e `info` escurecidos no tema claro e clareados no escuro para passar 4,5:1.
- Período do dashboard e modo do calendário eram abas sem painel (ARIA inválido). Viraram um grupo de rádios com rótulo (`SegmentedControl`).
- Prioridade e status no formulário de tarefa ganharam rótulo associado ao campo.
- O botão do menu da conta tem nome acessível em texto (`sr-only`) em vez de um `aria-label` diferente do texto visível.

## 4. Testes E2E

Playwright com Chromium em 360, 768 e 1280 px, contra um banco próprio (`deltask_e2e`) e um Ollama simulado.

| Cenário                                                                                                                                 | Arquivo             |
| --------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| Cadastro, saída e login; criar, concluir, editar e excluir tarefa                                                                       | `tasks.spec.ts`     |
| Assistente cria tarefa direto, pede confirmação para excluir, executa só no clique, mostra o trace e abre o painel com foco na mensagem | `assistant.spec.ts` |
| Título com HTML aparece como texto em 5 telas                                                                                           | `xss.spec.ts`       |
| axe e layout nas páginas públicas e do app, nos dois temas                                                                              | `a11y.spec.ts`      |

Roda no CI no job `e2e`; o relatório é publicado como artefato quando falha.

## 5. Limitações conhecidas

- **Nenhum modelo real foi avaliado.** Os testes usam fixtures e um Ollama simulado. A qualidade das respostas com Ollama, Gemini e Groq precisa de uma rodada manual com acesso a eles.
- **PostgreSQL 16 local, 17 no CI e no Docker Compose.** O bench rodou no 16; não há diferença esperada nas consultas usadas.
- **Bench de uma máquina só,** sem concorrência. Mede a consulta e a API, não a capacidade do servidor sob carga simultânea.
- **axe cobre cerca de metade dos critérios WCAG.** Navegação por teclado e foco são cobertos em parte pelos testes E2E; não houve teste com leitor de tela.
- **Streaming de tokens** ficou para a v2 (ADR-015).

## Como reproduzir

```bash
npm run format:check && npm run lint && npm run typecheck
npm test                    # precisa do Postgres de teste
npm run build && npm run check:bundle
npm run e2e                 # precisa do Postgres com o banco deltask_e2e
BENCH_DATABASE_URL=postgresql://deltask:deltask@localhost:5432/deltask_bench npm run bench -w backend
```

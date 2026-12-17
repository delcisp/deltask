# Deltask: Roadmap, riscos, custos e critérios de aceitação

> Fase 1. Status: **proposta, aguardando aprovação**.

## 1. Roadmap por fases

Cada fase termina com testes passando, revisão do Code Reviewer, documentação atualizada e um resumo para você validar. O trabalho vai em branches de funcionalidade (`feat/...`) com PRs pequenos para a `main`, sem force push.

| Fase | Entregas | Agentes envolvidos | Saída para você validar |
|---|---|---|---|
| **1. Discovery** ✅ (este pacote) | requirements, architecture, database, api, ai-agents, ai-providers, security, design-system, roadmap, ADRs 001–011 | Todos | Aprovação do planejamento |
| **2. Fundação** | Commit inicial com estes docs; monorepo (npm workspaces: frontend, backend, shared); ESLint, Prettier, Husky, gitleaks; CI no GitHub Actions; Docker Compose (Postgres 17); Prisma 7 + migrations + constraints; `config/env` validado; middlewares (helmet, cors, rate limit, requestId, erros RFC 9457, logger com redact); módulos **auth** e **users** (com preferências); Swagger; **Design System** (tokens, temas, componentes base, AppShell, página `/dev/design-system`); telas de login, cadastro e configurações (perfil e aparência) | Architect, Backend, Database, Security, Frontend, QA, Reviewer | Rodar localmente, criar conta, logar, trocar o tema; **aprovar o visual** na página do Design System antes das demais telas |
| **3. Core** | **tasks** (domínio, casos de uso, histórico, soft delete, idempotência), **analytics** (dashboard), **notifications** (job + eventos + sino), **history** (aba Tarefas); frontend de lista + filtros + detalhes, **Kanban**, **Calendário**, **Dashboard**, **Notificações**, **Histórico** | Backend, Database, Frontend, QA, Reviewer | Fluxo manual completo, sem IA |
| **4. IA** | `LlmProvider` + adaptadores **Ollama**, **Gemini**, **Groq** e Fake; `ProviderRegistry`, `QuotaGuard`, circuit breaker; ToolRegistry + 12 ferramentas; orquestrador, `IntentRouter`, Task/Planning/Priority; PendingAction + cartão de confirmação; contexto, resumo e conversas; **AI Activity Trace**; seção Assistente em Configurações; chat (página + painel ⌘J); conjunto de avaliação rodando com Ollama | AI, Security, Backend, Frontend, QA, Reviewer | Conversar com o assistente usando **Ollama na sua máquina** e, se quiser, **sua chave gratuita do Gemini**; ver o trace de cada resposta |
| **5. Qualidade** | Revisão arquitetural e de segurança (checklist de `security.md` §8), testes de carga das queries, Playwright em 360/768/1280 px, acessibilidade (axe), otimizações, correções | Todos | Relatório de qualidade |
| **6. Entrega** | README definitivo, guias de instalação, configuração (Ollama, Gemini, Groq) e uso, limites gratuitos atualizados, screenshots ou GIF, demo roteirizada; avaliação opcional de hospedagem gratuita (com sua aprovação) | Todos | Versão pronta para portfólio |

## 2. Dependências

- **Conectar o GitHub ao projeto (você):** o repositório `delcisp/deltask` está vazio e público, mas eu não consigo fazer push sem a conta conectada. É necessário antes da Fase 2.
- A Fase 4 reutiliza os casos de uso de `tasks` e `analytics` (Fase 3).
- O frontend da Fase 3 depende de `shared/` e do Design System (Fase 2).
- A avaliação com modelo real (Fase 4) depende do **Ollama instalado na sua máquina** (gratuito). O Gemini é opcional.
- Ferramentas locais gratuitas: Node.js LTS, Docker Desktop (ou Docker Engine), Git e Ollama.

## 3. Riscos

| # | Risco | Prob. | Impacto | Mitigação |
|---|---|---|---|---|
| R1 | Modelo local pequeno escolhe a ferramenta errada ou erra datas | **Alta** | Alto | Ferramentas planas, roteamento por especialista, tabela de datas no prompt, `DateResolver`, retentativa com dica, avaliação com critério ≥ 90%; Gemini como alternativa |
| R2 | Hardware insuficiente para o Ollama (respostas de 30 a 90 s) | Média | Médio | Modelo de 3B no perfil compacto; aviso na UI; Gemini gratuito como caminho sem hardware |
| R3 | Cota gratuita do Gemini ou Groq reduzida ou alterada | Média | Médio | Modelo e cotas por env, `QuotaGuard`, fallback, app funcional sem IA |
| R4 | Dados do plano gratuito do Gemini usados para treino | Certa (é a regra do plano) | Médio | Aviso em Configurações e no README; Ollama como padrão; não usar dados sensíveis reais |
| R5 | Diferenças de function calling entre provedores | Média | Médio | Formato interno neutro e testes de contrato com fixtures |
| R6 | Prompt injection via conteúdo das tarefas | Média | Alto | Dados marcados como não confiáveis, escopo de `userId` no servidor, confirmação fora do LLM |
| R7 | Ecossistema em majors recentes (TS 7, React Router 8, Vite 8, Vitest 5) com plugins incompatíveis | Média | Médio | Verificar no scaffold; fixar a major anterior quando necessário e registrar em ADR |
| R8 | Fusos e horário de verão geram bugs de data | Média | Médio | UTC no banco, `@date-fns/tz`, testes com fusos diferentes e virada de dia |
| R9 | Drag & drop pouco fluido ou inacessível no mobile | Média | Médio | `@dnd-kit` com sensores de toque e teclado; menu "Mover para…" |
| R10 | Escopo cresce | Média | Médio | Lista "fora do escopo"; mudanças passam pela sua aprovação |

## 4. Custos

| Item | Necessário? | Custo |
|---|---|---|
| Ollama + modelos abertos | Sim (padrão local) | **Zero** |
| Gemini API (Google AI Studio) | Opcional | **Zero** no plano gratuito, sem cartão |
| Groq | Opcional | **Zero** no plano gratuito |
| PostgreSQL, Node.js, Docker, Git | Sim | Zero (open source / uso pessoal) |
| GitHub + Actions | Sim | Zero em repositório público |
| Fontes e ícones | Sim | Zero (Inter, Space Grotesk, JetBrains Mono, Lucide: licenças livres) |
| Hospedagem pública | Opcional, Fase 6 | Avaliar opções gratuitas na época, com sua aprovação. Nada é contratado sem você |

Nenhuma dependência paga. OpenAI e Anthropic não são usadas pelo produto.

## 5. Critérios de aceitação

### Globais (toda entrega)
- [ ] `npm run lint`, `typecheck` e `test` passam no CI.
- [ ] Cobertura ≥ 80% em `domain` e `application` do backend.
- [ ] Revisão do Code Reviewer registrada, com apontamentos resolvidos.
- [ ] Documentação e Swagger atualizados; ADR para decisões novas.
- [ ] Sem `any` não justificado; sem segredos no repositório (gitleaks).
- [ ] Nenhum teste automatizado chama um provedor de IA real.

### Por funcionalidade
| Módulo | Critérios verificáveis |
|---|---|
| Auth | E-mail duplicado → 409; senha em bcrypt; access token expira em 15 min; refresh rotaciona; reuso fora da janela revoga a família; trocar e-mail exige senha; logout invalida o refresh; rota sem token → 401; login → 429 após 5 falhas |
| Isolamento | Em **todos** os endpoints e **todas** as ferramentas, o usuário B recebe 404 para recursos do usuário A (teste parametrizado) |
| Tarefas | CRUD completo; título vazio → 422; enum inválido → 422; transição proibida → 409; filtros combinados corretos; busca ignora maiúsculas e acentos; toda mutação gera `TaskHistory` na mesma transação; `Idempotency-Key` repetida não duplica |
| Dashboard | Números batem com contagem SQL independente; atrasadas seguem RF-TASK-07; produtividade respeita o fuso |
| Kanban | Mover persiste status e posição; erro faz rollback visual com toast; funciona por teclado |
| Calendário | Tarefa às 23:30 em São Paulo aparece no dia certo; atrasadas destacadas; visões mês e semana |
| Notificações | Job rodado duas vezes não duplica; aviso de vencimento respeita `dueSoonHours`; concluir tarefa gera notificação; sino mostra não lidas |
| Histórico | Abas Tarefas, Agente e Conversas com filtros e paginação |
| Assistente | Os 8 exemplos do briefing passam no conjunto de avaliação **com Ollama** (modelo recomendado) e com Gemini; falta de título ou data ambígua → pergunta; exclusão e lote → cartão, nada muda sem clique; só confirma após `ok=true`; provedor fora do ar ou sem cota → mensagem clara, fallback quando configurado, resto do app funciona; toda execução gera `AgentRun` + passos; injeção via título não exclui nada nem altera mais de 1 tarefa |
| AI Provider | Trocar `AI_PROVIDER` entre `ollama`, `gemini` e `groq` sem mudar código; modelo sem suporte a ferramentas aparece como indisponível; nenhuma chave no frontend |
| Activity Trace | Cada resposta mostra agente, etapa, ferramenta, status, resultado e horário; nenhum raciocínio interno do modelo |
| UI | Dark e light em todas as telas; 360 px sem rolagem horizontal (exceto o Kanban); loading, empty e error presentes; axe sem violações sérias |
| Docs | README permite subir do zero com `docker compose up` + `npm run dev` + `ollama pull` em ≤ 15 min (sem contar o download do modelo) |

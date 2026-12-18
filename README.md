# Deltask

**Gerenciador de tarefas com um assistente de IA que executa ações reais, com sua aprovação.** Lista, Kanban, calendário e dashboard, mais o **Deltask AI**: você escreve em português, ele cria, organiza e planeja tarefas, e pede confirmação antes de qualquer coisa destrutiva.

Roda inteiro na sua máquina e **sem custo**: a IA usa Ollama (local), Gemini (plano gratuito) ou Groq (plano gratuito). Nenhuma API paga.

![O assistente cria uma tarefa direto, pede aprovação para excluir outra e mostra os passos que executou](docs/assets/assistente.gif)

<sub>GIF gravado com o modelo simulado dos testes E2E, por isso as respostas são roteirizadas. A interface, a API e o banco são os reais.</sub>

## Destaques

- **Assistente com confirmação humana.** O modelo escolhe ferramentas; o servidor valida, autoriza e executa. Exclusões e mudanças em lote viram um cartão que só o seu clique aprova, verificado fora do modelo.
- **AI Activity Trace.** Cada resposta mostra o que foi feito: intenção, ferramentas, resultado e tempo. Mostra fatos, não o raciocínio do modelo.
- **Orquestração própria, sem framework.** Um orquestrador com especialistas (tarefas, planejamento, prioridade), 12 ferramentas, fallback entre provedores e cotas por provedor e por usuário.
- **Produto completo.** Autenticação com refresh token rotativo, Kanban com arrastar e teclado, calendário no fuso do usuário, notificações, histórico de alterações, tema claro e escuro, layout de 360 px a desktop.
- **Qualidade medida.**
  - 203 testes unitários e de integração, com Postgres real.
  - E2E com Playwright em 3 tamanhos de tela.
  - axe sem violações sérias.
  - p95 abaixo de 50 ms com 10 mil tarefas por usuário.
  - Detalhes no [relatório de qualidade](docs/quality-report.md).

## Telas

| Dashboard                                                                                            | Kanban                                                                    |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| ![Dashboard com resumo, produtividade e prioridades](docs/assets/screenshots/dashboard.png)          | ![Kanban com quatro colunas](docs/assets/screenshots/kanban.png)          |
| **Assistente pedindo aprovação**                                                                     | **Tema escuro**                                                           |
| ![Cartão de confirmação para excluir uma tarefa](docs/assets/screenshots/assistente-confirmacao.png) | ![Dashboard no tema escuro](docs/assets/screenshots/dashboard-escuro.png) |

Mais telas, incluindo celular: [`docs/assets/screenshots`](docs/assets/screenshots).

## Rodar em 3 comandos (Docker)

Pré-requisito: Docker com Compose.

```bash
git clone https://github.com/delcisp/deltask.git && cd deltask
cp backend/.env.example backend/.env   # depois preencha JWT_SECRET (openssl rand -base64 48)
docker compose up -d --build
```

Abra http://localhost:8080. Para ter dados de exemplo (precisa de Node.js):

```bash
npm run seed:demo -- --url=http://localhost:8080   # demo@deltask.local / deltask-demo1
```

O assistente precisa de um modelo: veja [Configurar a IA](docs/guides/configurar-ia.md). Sem ele, o resto do app funciona normalmente.

## Guias

| Guia                                            | Conteúdo                                                                     |
| ----------------------------------------------- | ---------------------------------------------------------------------------- |
| [Instalação](docs/guides/instalacao.md)         | Docker Compose ou modo desenvolvimento, conta demo, problemas comuns         |
| [Configurar a IA](docs/guides/configurar-ia.md) | Ollama, Gemini e Groq passo a passo, modelos por hardware, limites gratuitos |
| [Como usar](docs/guides/uso.md)                 | Cada tela e o que o assistente pode fazer                                    |
| [Demo roteirizada](docs/guides/demo.md)         | Apresentação de 5 minutos, com o que destacar                                |
| [Publicar online](docs/guides/deploy.md)        | Demo gratuita com Render, Neon e Gemini                                      |

## Tecnologias

| Camada    | Stack                                                                                                                 |
| --------- | --------------------------------------------------------------------------------------------------------------------- |
| Frontend  | React 19, Vite 8, Tailwind CSS 4, Radix UI (padrão shadcn/ui), React Router, TanStack Query 5, React Hook Form, Zod 4 |
| Backend   | Node.js 22+, Express 5, Prisma 7, PostgreSQL 17, JWT (jose), bcrypt, helmet, pino, OpenAPI 3.1                        |
| IA        | Ollama, Gemini API e Groq por uma camada própria de provedores (`LlmProvider`)                                        |
| Contratos | Pacote `@deltask/shared` com schemas Zod usados no backend, no frontend e no OpenAPI                                  |
| Qualidade | TypeScript strict, ESLint, Prettier, Vitest, Supertest, Testing Library, Playwright, axe, gitleaks, GitHub Actions    |
| Execução  | Docker Compose (Postgres, migrations, API e nginx)                                                                    |

## Arquitetura

```
deltask/
├── shared/      # contratos Zod e enums (@deltask/shared)
├── backend/     # API: monólito modular (auth, users, tasks, analytics, notifications, history, assistant)
├── frontend/    # SPA React + Design System
├── e2e/         # Playwright + axe, com Ollama simulado
├── scripts/     # conta demo, screenshots, verificação do bundle
└── docs/        # requisitos, arquitetura, banco, API, IA, segurança, ADRs, guias
```

Cada módulo do backend tem domínio, aplicação, infraestrutura e HTTP, e os módulos só se falam pelo `index.ts` uns dos outros (regra do ESLint). As decisões estão registradas em [17 ADRs](docs/decisions/README.md).

## Desenvolvimento

```bash
npm install
docker compose up -d postgres
cp backend/.env.example backend/.env   # preencha JWT_SECRET
npm run db:migrate
npm run dev                            # API em :3333, frontend em :5173, Swagger em :3333/api/docs
```

| Comando                                                     | O que faz                                                                                        |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `npm test`                                                  | Testes de shared, backend (Postgres real, banco `deltask_test`) e frontend. Nenhum chama IA real |
| `npm run lint`, `npm run typecheck`, `npm run format:check` | Verificações estáticas                                                                           |
| `npm run build` e `npm run check:bundle`                    | Build e checagem de que nenhuma chave foi parar no frontend                                      |
| `npm run e2e`                                               | Playwright + axe em 360, 768 e 1280 px (precisa do banco `deltask_e2e`)                          |
| `npm run bench -w backend`                                  | Teste de carga das consultas (precisa de `BENCH_DATABASE_URL`)                                   |
| `npm run eval -w backend -- --provider=ollama`              | Avalia um modelo com cerca de 40 pedidos em português                                            |
| `npm run seed:demo`                                         | Cria a conta demo                                                                                |
| `node scripts/capture-screenshots.mjs`                      | Regera as imagens deste README                                                                   |

Detalhes de E2E, bench e avaliação de modelos estão em [Instalação](docs/guides/instalacao.md), no [relatório de qualidade](docs/quality-report.md) e em [Configurar a IA](docs/guides/configurar-ia.md).

## Documentação

- [`docs/`](docs/README.md): requisitos, arquitetura, banco, API, agentes de IA, provedores gratuitos, segurança e Design System.
- [Relatório de qualidade](docs/quality-report.md): segurança, desempenho, acessibilidade e E2E.
- [Avaliação de hospedagem gratuita](docs/hospedagem.md) e [guia de deploy](docs/guides/deploy.md).

## Licença

MIT

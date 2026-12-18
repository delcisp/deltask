# Deltask

**Intelligent Task Management Platform.** Gerencie suas tarefas por lista, Kanban e calendário, ou converse com o **Deltask AI**, um agente que entende linguagem natural e executa operações reais e autorizadas no sistema.

> 🚧 Em desenvolvimento. Fase 2 (fundação): autenticação, usuários, banco e Design System prontos. Próxima: tarefas, Kanban, calendário e dashboard.

## Destaques

- Full Stack em TypeScript: React + Vite + Tailwind no frontend, Express + Prisma + PostgreSQL no backend.
- Agente orquestrador com especialistas (Task, Planning, Priority), function calling com 12 ferramentas, confirmação humana para ações destrutivas e **AI Activity Trace**.
- **Sem custos de IA:** roda com **Ollama** (local), **Gemini** (plano gratuito) ou **Groq** (plano gratuito). Nenhuma API paga é necessária.

## Tecnologias

| Camada    | Stack                                                                                                                           |
| --------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Frontend  | React 19, Vite 8, Tailwind CSS 4, Radix UI (padrão shadcn/ui), React Router 8, TanStack Query 5, React Hook Form, Zod 4, Lucide |
| Backend   | Node.js 22+, Express 5, Prisma 7, PostgreSQL 17, JWT (jose), bcrypt, helmet, express-rate-limit, pino, Swagger/OpenAPI 3.1      |
| Contratos | Pacote `@deltask/shared` com schemas Zod usados no backend, no frontend e na geração do OpenAPI                                 |
| Qualidade | TypeScript 6 strict, ESLint 10, Prettier, Vitest, Supertest, Testing Library, Husky, GitHub Actions, gitleaks                   |

## Estrutura

```
deltask/
├── shared/      # contratos Zod e enums (@deltask/shared)
├── backend/     # API Express (Modular Monolith: auth, users, ...) + Prisma
├── frontend/    # SPA React + Design System
└── docs/        # requisitos, arquitetura, banco, API, IA, segurança, ADRs
```

## Como rodar localmente

Pré-requisitos: **Node.js 22.22+**, **Docker** (para o PostgreSQL) e Git. Nada pago.

```bash
git clone https://github.com/delcisp/deltask.git
cd deltask
npm install                         # instala tudo e gera o cliente do Prisma

docker compose up -d postgres       # PostgreSQL 17 com os bancos deltask e deltask_test
cp backend/.env.example backend/.env
# Gere um JWT_SECRET e cole no backend/.env:
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"

npm run db:migrate                  # aplica as migrations
npm run dev                         # API em :3333 e web em :5173
```

Abra http://localhost:5173 e crie sua conta.

| Endereço                                | O que é                                          |
| --------------------------------------- | ------------------------------------------------ |
| http://localhost:5173                   | Aplicação                                        |
| http://localhost:5173/dev/design-system | Vitrine do Design System (só em desenvolvimento) |
| http://localhost:3333/api/docs          | Swagger UI da API                                |

## Testes e qualidade

```bash
npm test             # shared, backend (integração com Postgres real) e frontend
npm run lint
npm run typecheck
npm run build
```

Os testes do backend usam o banco `deltask_test` (variável `TEST_DATABASE_URL`). Nenhum teste chama provedores de IA.

**E2E e acessibilidade (Playwright + axe).** Fluxos de conta, tarefas, assistente e XSS, mais axe (WCAG 2.1 AA) nos dois temas, em 360, 768 e 1280 px. Sobem sozinhos um Ollama falso, a API e o frontend:

```bash
docker compose exec postgres createdb -U deltask deltask_e2e   # uma vez
npx playwright install chromium                                # uma vez
npm run e2e
```

**Carga das consultas.** Seed de 5 usuários × 10 mil tarefas e p95 por endpoint (meta: 50 ms), num banco próprio que é apagado:

```bash
docker compose exec postgres createdb -U deltask deltask_bench   # uma vez
BENCH_DATABASE_URL=postgresql://deltask:deltask@localhost:5432/deltask_bench npm run bench -w backend
```

`npm run check:bundle` (depois do build) confere que nenhuma chave ou variável do servidor foi parar no bundle do frontend.

## Configurar a IA (sem custo)

O assistente funciona com **Ollama** (local), **Gemini** (chave gratuita) ou **Groq** (plano gratuito). O resto do app funciona sem nenhum deles.

**Ollama (padrão):**

```bash
# 1. Instale pelo site oficial (ollama.com/download) e baixe um modelo com suporte a ferramentas
ollama pull qwen3.5:9b
ollama show qwen3.5:9b      # "tools" precisa aparecer em Capabilities
# 2. No backend/.env
AI_PROVIDER=ollama
OLLAMA_MODEL=qwen3.5:9b
```

**Gemini:** crie uma chave em aistudio.google.com (sem cartão) e use `AI_PROVIDER=gemini` e `GEMINI_API_KEY=...`. No plano gratuito, o Google pode usar o conteúdo para melhorar os produtos dele: não use dados sensíveis reais.

**Reserva:** `AI_FALLBACK_PROVIDER=gemini` (ou `ollama`, `groq`) responde quando o principal está fora do ar ou sem cota.

**Avaliar um modelo** (cerca de 40 pedidos em português, sem tocar nas suas tarefas):

```bash
npm run eval -w backend -- --provider=ollama
npm run eval -w backend -- --provider=gemini --yes   # gasta ~120 requisições da cota
```

O critério para adotar um modelo como padrão é acertar pelo menos 90%. Limites gratuitos, hardware recomendado e todas as variáveis estão em [`docs/ai-providers.md`](docs/ai-providers.md).

## Documentação

O planejamento técnico completo está em [`docs/`](docs/README.md): requisitos, arquitetura, banco de dados, API, agentes de IA, provedores gratuitos, segurança, Design System, roadmap e ADRs.

## Licença

MIT

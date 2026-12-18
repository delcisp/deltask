# Instalação

Duas formas de rodar o Deltask na sua máquina, as duas sem custo. Escolha uma.

|                     | Docker Compose        | Desenvolvimento (`npm run dev`)           |
| ------------------- | --------------------- | ----------------------------------------- |
| Para quê            | Ver o app funcionando | Mexer no código                           |
| Precisa de          | Docker                | Node.js 22.22+ e Docker (só para o banco) |
| Endereço            | http://localhost:8080 | http://localhost:5173                     |
| Recarrega ao editar | Não                   | Sim                                       |

Nos dois casos, o assistente precisa de um modelo de IA. Veja [Configurar a IA](configurar-ia.md). O resto do app (tarefas, Kanban, calendário, dashboard) funciona sem ele.

## Opção 1: Docker Compose

Pré-requisitos: [Docker](https://docs.docker.com/get-docker/) com o Compose (Docker Desktop no Mac e no Windows) e Git.

```bash
git clone https://github.com/delcisp/deltask.git
cd deltask
cp backend/.env.example backend/.env
```

Abra `backend/.env` e preencha `JWT_SECRET` com um valor aleatório de pelo menos 32 caracteres. Para gerar um:

```bash
openssl rand -base64 48
```

Depois:

```bash
docker compose up -d --build
```

Na primeira vez, o build leva alguns minutos. O Compose sobe quatro serviços, nesta ordem:

1. `postgres`: PostgreSQL 17, publicado só em `127.0.0.1:5432`.
2. `migrate`: aplica as migrations e termina.
3. `api`: a API, sem porta publicada (só o `web` fala com ela).
4. `web`: nginx com o frontend em http://localhost:8080, repassando `/api` para a API.

Abra http://localhost:8080 e crie sua conta. Para ter dados de exemplo, veja [Conta demo](#conta-demo).

Comandos úteis:

```bash
docker compose ps                 # estado dos serviços
docker compose logs -f api        # logs da API
docker compose down               # para tudo (os dados ficam no volume)
docker compose down -v            # para tudo e APAGA o banco
docker compose up -d --build      # depois de um git pull
```

As variáveis do `backend/.env` valem para a API do Compose, exceto `DATABASE_URL`, `WEB_ORIGIN`, `NODE_ENV` e `TRUST_PROXY`, que o `docker-compose.yml` define.

## Opção 2: Desenvolvimento

Pré-requisitos: **Node.js 22.22 ou mais novo**, Docker (só para o banco) e Git.

```bash
git clone https://github.com/delcisp/deltask.git
cd deltask
npm install                         # instala tudo e gera o cliente do Prisma
docker compose up -d postgres       # só o banco (cria deltask e deltask_test)
cp backend/.env.example backend/.env
# preencha JWT_SECRET no backend/.env (ver acima)
npm run db:migrate                  # aplica as migrations
npm run dev                         # API em :3333 e frontend em :5173
```

| Endereço                                | O que é                                          |
| --------------------------------------- | ------------------------------------------------ |
| http://localhost:5173                   | Aplicação                                        |
| http://localhost:3333/api/docs          | Swagger da API (só em desenvolvimento)           |
| http://localhost:5173/dev/design-system | Vitrine do Design System (só em desenvolvimento) |

Já tem PostgreSQL instalado? Pule o Docker: crie os bancos `deltask` e `deltask_test` e ajuste `DATABASE_URL` e `TEST_DATABASE_URL` no `.env`.

## Conta demo

Cria a conta `demo@deltask.local` com 17 tarefas variadas (atrasadas, para hoje, da semana, concluídas), usando a própria API. Precisa do Node.js e do app rodando.

```bash
npm run seed:demo                                   # npm run dev
npm run seed:demo -- --url=http://localhost:8080    # Docker Compose
```

A senha é `deltask-demo1`, ou a que você definir em `DEMO_PASSWORD`. Se a conta já existir, o script não muda nada. Use só localmente.

## Problemas comuns

| Sintoma                                           | Causa provável e solução                                                                                                                                 |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `JWT_SECRET precisa ter pelo menos 32 caracteres` | Preencha `JWT_SECRET` no `backend/.env`                                                                                                                  |
| `env file backend/.env not found`                 | Rode `cp backend/.env.example backend/.env`                                                                                                              |
| Porta 5432 ocupada                                | Já existe um Postgres na máquina. Pare-o ou use-o direto (Opção 2)                                                                                       |
| Login funciona mas a sessão cai ao recarregar     | O navegador bloqueou o cookie `Secure` em HTTP. Chrome e Firefox aceitam em `localhost`; em outro host, use HTTPS ou `COOKIE_SECURE=false` só localmente |
| Assistente diz que o provedor está indisponível   | Veja [Configurar a IA](configurar-ia.md#problemas-comuns)                                                                                                |

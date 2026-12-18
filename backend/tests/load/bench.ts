/* eslint-disable no-console -- relatório no terminal */
/**
 * Teste de carga das consultas (database.md §5): 10 mil tarefas por usuário, meta de p95 < 50 ms
 * por endpoint. Roda contra um banco PRÓPRIO, que é apagado:
 *
 *   createdb deltask_bench
 *   BENCH_DATABASE_URL=postgresql://deltask:deltask@localhost:5432/deltask_bench npm run bench -w backend
 *
 * Mede pela API (Express + Prisma + JSON), como o frontend usa, e imprime os planos
 * (EXPLAIN ANALYZE) das consultas mais pesadas.
 */
import { execFileSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { loadEnv } from '../../src/config/env.js';
import { buildContainer } from '../../src/container.js';
import { createPrismaClient } from '../../src/infrastructure/prisma/client.js';
import { BcryptPasswordHasher } from '../../src/infrastructure/security/PasswordHasher.js';
import { PrismaNotificationRepository } from '../../src/modules/notifications/index.js';

const url = process.env.BENCH_DATABASE_URL;
if (!url || !/bench/.test(new URL(url).pathname)) {
  console.error(
    'Defina BENCH_DATABASE_URL apontando para um banco com "bench" no nome (ele é apagado).',
  );
  process.exit(1);
}

const TASKS_PER_USER = Number(process.env.BENCH_TASKS ?? 10_000);
const OTHER_USERS = 4;
const RUNS = 30;
const TARGET_MS = 50;

execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
  env: { ...process.env, DATABASE_URL: url },
  stdio: 'ignore',
});

const db = createPrismaClient(url);
// Começa do zero: tudo pendura em User (ON DELETE CASCADE).
await db.$executeRaw`TRUNCATE TABLE "User" CASCADE`;
const env = loadEnv({
  ...process.env,
  NODE_ENV: 'test',
  LOG_LEVEL: 'silent',
  DATABASE_URL: url,
  WEB_ORIGIN: 'http://localhost:5173',
  JWT_SECRET: 'bench-secret-with-at-least-thirty-two-characters!!',
});
const unlimited = { windowMs: 60_000, limit: 1_000_000 };
const { appDeps } = buildContainer(env, {
  db,
  hasher: new BcryptPasswordHasher(4),
  rateLimits: { global: unlimited, login: unlimited, loginPerIp: unlimited, register: unlimited },
  ai: { providers: new Map() },
});
const app = createApp(appDeps);

async function register(email: string) {
  const res = await request(app)
    .post('/api/v1/auth/register')
    .send({ name: 'Carga', email, password: 'senhaForte1', timezone: 'America/Sao_Paulo' })
    .expect(201);
  return { token: res.body.accessToken as string, id: res.body.user.id as string };
}

// ---------- Seed ----------
const t0 = performance.now();
const target = await register('carga@example.com');
const others = [];
for (let i = 0; i < OTHER_USERS; i++) others.push(await register(`outro${i}@example.com`));

for (const user of [target, ...others]) {
  // Tarefas com datas de -180 a +180 dias, ~25 % concluídas, ~3 % excluídas, títulos variados.
  await db.$executeRaw`
    INSERT INTO "Task" ("id","userId","title","description","priority","status","dueDate","dueHasTime",
                        "position","completedAt","deletedAt","createdAt","updatedAt")
    SELECT gen_random_uuid(), ${user.id}::uuid,
           (ARRAY['Relatório','Reunião','Estudar','Pagar conta','Revisar','Comprar','Ligar para','Planejar'])[1 + i % 8]
             || ' ' || i,
           CASE WHEN i % 3 = 0 THEN 'Descrição da tarefa ' || i || ' com detalhes de contexto' END,
           (ARRAY['LOW','MEDIUM','HIGH','URGENT'])[1 + i % 4]::"TaskPriority",
           s.status::"TaskStatus",
           CASE WHEN i % 10 = 0 THEN NULL
                ELSE date_trunc('day', now()) + ((i % 361) - 180) * interval '1 day'
                     + CASE WHEN i % 4 = 0 THEN interval '14 hours' ELSE interval '12 hours' END END,
           i % 4 = 0,
           i * 1024,
           CASE WHEN s.status = 'COMPLETED' THEN now() - (i % 60) * interval '1 day' END,
           CASE WHEN i % 33 = 0 THEN now() - interval '2 days' END,
           now() - (i % 365) * interval '1 day',
           now() - (i % 30) * interval '1 day'
    FROM generate_series(1, ${TASKS_PER_USER}) AS i,
         LATERAL (SELECT (ARRAY['PENDING','IN_PROGRESS','COMPLETED','PENDING'])[1 + i % 4] AS status) s`;
  // Dois registros de histórico por tarefa.
  await db.$executeRaw`
    INSERT INTO "TaskHistory" ("id","taskId","userId","action","source","newData","createdAt")
    SELECT gen_random_uuid(), t."id", t."userId", a.action::"TaskAction",
           CASE WHEN random() < 0.2 THEN 'AGENT' ELSE 'USER' END::"ChangeSource",
           jsonb_build_object('title', t."title"), t."createdAt" + a.n * interval '1 hour'
    FROM "Task" t CROSS JOIN (VALUES (0,'CREATED'),(1,'UPDATED')) AS a(n, action)
    WHERE t."userId" = ${user.id}::uuid`;
  await db.$executeRaw`
    INSERT INTO "Notification" ("id","userId","taskId","type","title","dedupeKey","readAt","createdAt")
    SELECT gen_random_uuid(), ${user.id}::uuid, NULL, 'OVERDUE', 'Atrasada ' || i, 'BENCH:' || i,
           CASE WHEN i % 2 = 0 THEN now() END, now() - i * interval '1 hour'
    FROM generate_series(1, 500) AS i`;
  // 100 conversas com 20 mensagens e uma execução por pergunta.
  await db.$executeRaw`
    INSERT INTO "Conversation" ("id","userId","title","createdAt","updatedAt")
    SELECT gen_random_uuid(), ${user.id}::uuid, 'Conversa ' || i, now() - i * interval '1 day', now() - i * interval '1 hour'
    FROM generate_series(1, 100) AS i`;
  await db.$executeRaw`
    INSERT INTO "AgentRun" ("id","userId","conversationId","provider","model","status","llmCalls","startedAt","finishedAt")
    SELECT gen_random_uuid(), c."userId", c."id", 'OLLAMA', 'qwen3.5:9b', 'COMPLETED', 2,
           c."createdAt" + m * interval '1 minute', c."createdAt" + m * interval '1 minute' + interval '3 seconds'
    FROM "Conversation" c CROSS JOIN generate_series(1, 10) AS m
    WHERE c."userId" = ${user.id}::uuid`;
  await db.$executeRaw`
    INSERT INTO "Message" ("id","conversationId","role","content","metadata","createdAt")
    SELECT gen_random_uuid(), r."conversationId", x.role::"MessageRole",
           CASE WHEN x.role = 'USER' THEN 'Pergunta' ELSE 'Resposta' END,
           jsonb_build_object('runId', r."id"::text), r."startedAt" + x.n * interval '1 second'
    FROM "AgentRun" r CROSS JOIN (VALUES (0,'USER'),(1,'ASSISTANT')) AS x(n, role)
    WHERE r."userId" = ${user.id}::uuid`;
}
await db.$executeRaw`ANALYZE`;
const seedSeconds = ((performance.now() - t0) / 1000).toFixed(1);

// ---------- Medição ----------
const today = new Date();
const iso = (d: Date) => d.toISOString().slice(0, 10);
const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
const calendarFrom = new Date(monthStart.getTime() - 6 * 86_400_000);
const calendarTo = new Date(monthStart.getTime() + 41 * 86_400_000);

const ENDPOINTS: [string, string][] = [
  ['Lista padrão (prazo, 20)', '/tasks'],
  ['Lista: busca "relatorio"', '/tasks?q=relatorio'],
  ['Lista: busca rara "xyz"', '/tasks?q=xyz'],
  ['Lista: atrasadas', '/tasks?overdue=true'],
  ['Lista: pendentes + alta', '/tasks?status=PENDING&priority=HIGH,URGENT'],
  ['Lista: página 200', '/tasks?page=200'],
  ['Lista: criadas recentes', '/tasks?sort=createdAt:desc'],
  ['Kanban (100 por coluna)', '/tasks?status=PENDING&sort=position:asc&pageSize=100'],
  ['Calendário (6 semanas)', `/calendar?from=${iso(calendarFrom)}&to=${iso(calendarTo)}`],
  ['Dashboard: resumo', '/dashboard/summary'],
  ['Dashboard: produtividade 30d', '/dashboard/productivity?range=30d'],
  ['Dashboard: próximas', '/dashboard/upcoming'],
  ['Dashboard: atividade', '/dashboard/activity'],
  ['Histórico de tarefas', '/history/tasks'],
  ['Histórico: só assistente', '/history/tasks?source=AGENT'],
  ['Notificações', '/notifications'],
  ['Conversas', '/assistant/conversations'],
  ['Conversas: busca', '/assistant/conversations?q=conversa%201'],
  ['Execuções do assistente', '/assistant/runs'],
];

const auth = { Authorization: `Bearer ${target.token}` };
const results: { name: string; p50: number; p95: number; max: number }[] = [];
for (const [name, path] of ENDPOINTS) {
  const times: number[] = [];
  for (let i = 0; i < RUNS + 3; i++) {
    const start = performance.now();
    const res = await request(app).get(`/api/v1${path}`).set(auth);
    const elapsed = performance.now() - start;
    if (res.status !== 200) throw new Error(`${path} → ${res.status} ${JSON.stringify(res.body)}`);
    if (i >= 3) times.push(elapsed); // 3 aquecimentos
  }
  times.sort((a, b) => a - b);
  const pick = (q: number) => times[Math.min(times.length - 1, Math.floor(q * times.length))]!;
  results.push({ name, p50: pick(0.5), p95: pick(0.95), max: times.at(-1)! });
}

// O job de notificações varre todos os usuários (a cada 5 min em produção).
const notificationRepo = new PrismaNotificationRepository(db);
const jobTimes: number[] = [];
for (let i = 0; i < 5; i++) {
  const start = performance.now();
  await notificationRepo.generateScheduled(new Date());
  jobTimes.push(performance.now() - start);
}
jobTimes.sort((a, b) => a - b);

// ---------- Planos ----------
const plans: Record<string, string> = {};
async function explain(name: string, rows: Promise<{ 'QUERY PLAN': string }[]>) {
  plans[name] = (await rows).map((r) => r['QUERY PLAN']).join('\n');
}
await explain(
  'Busca (trigram)',
  db.$queryRaw`EXPLAIN (ANALYZE, BUFFERS) SELECT "id" FROM "Task"
    WHERE "userId" = ${target.id}::uuid AND "deletedAt" IS NULL
      AND f_unaccent(lower("title" || ' ' || coalesce("description", ''))) LIKE '%' || f_unaccent(lower('relatorio')) || '%'
    ORDER BY "dueDate" ASC NULLS LAST, "id" LIMIT 20`,
);
await explain(
  'Lista padrão',
  db.$queryRaw`EXPLAIN (ANALYZE, BUFFERS) SELECT "id" FROM "Task"
    WHERE "userId" = ${target.id}::uuid AND "deletedAt" IS NULL
    ORDER BY "dueDate" ASC NULLS LAST, "id" LIMIT 20`,
);
await explain(
  'Contagem por status',
  db.$queryRaw`EXPLAIN (ANALYZE, BUFFERS) SELECT "status", count(*) FROM "Task"
    WHERE "userId" = ${target.id}::uuid AND "deletedAt" IS NULL GROUP BY "status"`,
);

// ---------- Relatório ----------
const fmt = (n: number) => n.toFixed(1).padStart(7);
console.log(
  `\nSeed: ${OTHER_USERS + 1} usuários × ${TASKS_PER_USER} tarefas (+ histórico, notificações, conversas) em ${seedSeconds} s`,
);
console.log(
  `Medição: ${RUNS} requisições por endpoint, pela API, depois de 3 aquecimentos. Meta: p95 < ${TARGET_MS} ms.\n`,
);
console.log('| Endpoint | p50 (ms) | p95 (ms) | máx (ms) | Meta |');
console.log('| --- | ---: | ---: | ---: | :---: |');
let failed = 0;
for (const r of results) {
  const ok = r.p95 < TARGET_MS;
  if (!ok) failed++;
  console.log(
    `| ${r.name} | ${fmt(r.p50)} | ${fmt(r.p95)} | ${fmt(r.max)} | ${ok ? 'ok' : 'ACIMA'} |`,
  );
}
console.log(
  `\nJob de notificações (${OTHER_USERS + 1} usuários): mediana ${fmt(jobTimes[2]!)} ms, máx ${fmt(jobTimes.at(-1)!)} ms`,
);
for (const [name, plan] of Object.entries(plans)) {
  console.log(`\n#### ${name}\n\`\`\`\n${plan}\n\`\`\``);
}
await db.$disconnect();
process.exit(failed ? 1 : 0);

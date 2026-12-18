// Cria uma conta de demonstração com tarefas variadas, pela própria API (mesmas regras do app).
//
//   npm run seed:demo                                  # npm run dev (http://localhost:5173)
//   npm run seed:demo -- --url=http://localhost:8080   # docker compose up
//
// Conta: demo@deltask.local. Senha: DEMO_PASSWORD ou "deltask-demo1". Só para uso local.
// Se a conta já existir, nada é criado de novo.

const arg = (name, fallback) =>
  process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? fallback;

const baseUrl = arg('url', 'http://localhost:5173').replace(/\/$/, '');
const email = arg('email', 'demo@deltask.local');
const password = process.env.DEMO_PASSWORD ?? 'deltask-demo1';
const timezone = 'America/Sao_Paulo';

async function api(path, { token, body, method = body ? 'POST' : 'GET' } = {}) {
  const res = await fetch(`${baseUrl}/api/v1${path}`, {
    method,
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  return { status: res.status, data };
}

/** `AAAA-MM-DD` daqui a `days` dias, no fuso da conta demo. */
function day(days) {
  const d = new Date(Date.now() + days * 86_400_000);
  return d.toLocaleDateString('en-CA', { timeZone: timezone });
}

const TASKS = [
  // Atrasadas
  { title: 'Enviar relatório mensal de despesas', priority: 'HIGH', dueDate: day(-2) },
  { title: 'Renovar assinatura do domínio', priority: 'URGENT', dueDate: day(-1) },
  // Hoje e amanhã
  {
    title: 'Revisar pull request do módulo de pagamentos',
    priority: 'HIGH',
    dueDate: day(0),
    status: 'IN_PROGRESS',
    description: 'Conferir os testes de integração e o tratamento de erros do gateway.',
  },
  { title: 'Pagar conta de luz', priority: 'MEDIUM', dueDate: day(0) },
  { title: 'Preparar slides da reunião de planejamento', priority: 'HIGH', dueDate: day(1) },
  // Esta semana
  {
    title: 'Estudar Node.js: streams e backpressure',
    priority: 'MEDIUM',
    dueDate: day(2),
    status: 'IN_PROGRESS',
    description:
      '- Ler a documentação de `stream`\n- Fazer o exercício de pipeline\n- Anotar dúvidas',
  },
  { title: 'Agendar consulta no dentista', priority: 'LOW', dueDate: day(3) },
  { title: 'Atualizar o currículo com o projeto Deltask', priority: 'MEDIUM', dueDate: day(4) },
  { title: 'Correr 5 km no parque', priority: 'LOW', dueDate: day(5) },
  // Mais adiante e sem prazo
  { title: 'Planejar a viagem de fim de ano', priority: 'MEDIUM', dueDate: day(10) },
  {
    title: 'Ler "Designing Data-Intensive Applications", capítulo 5',
    priority: 'LOW',
    dueDate: day(14),
  },
  { title: 'Organizar fotos do celular', priority: 'LOW' },
  { title: 'Ideias para o próximo projeto de portfólio', priority: 'LOW' },
];

const COMPLETED = [
  { title: 'Configurar o ambiente de desenvolvimento', priority: 'HIGH', dueDate: day(-3) },
  { title: 'Comprar presente de aniversário da Ana', priority: 'MEDIUM', dueDate: day(-1) },
  { title: 'Responder e-mails pendentes', priority: 'MEDIUM', dueDate: day(0) },
  { title: 'Fazer backup do notebook', priority: 'LOW' },
];

async function main() {
  const health = await fetch(`${baseUrl}/api/v1/health`).catch(() => null);
  if (!health?.ok) {
    throw new Error(
      `A API não respondeu em ${baseUrl}. Suba o app antes (npm run dev ou docker compose up).`,
    );
  }

  const reg = await api('/auth/register', {
    body: { name: 'Delta Demo', email, password, timezone },
  });
  if (reg.status === 409) {
    console.log(`A conta ${email} já existe. Nada foi alterado.`);
    return;
  }
  if (reg.status !== 201)
    throw new Error(`Cadastro falhou (${reg.status}): ${JSON.stringify(reg.data)}`);
  const token = reg.data.accessToken;

  for (const task of TASKS) {
    const res = await api('/tasks', { token, body: task });
    if (res.status !== 201) throw new Error(`Falha ao criar "${task.title}": ${res.status}`);
  }
  for (const task of COMPLETED) {
    const res = await api('/tasks', { token, body: task });
    if (res.status !== 201) throw new Error(`Falha ao criar "${task.title}": ${res.status}`);
    const done = await api(`/tasks/${res.data.id}/complete`, { token, method: 'POST' });
    if (done.status !== 200) throw new Error(`Falha ao concluir "${task.title}": ${done.status}`);
  }

  console.log(`Conta demo criada em ${baseUrl}`);
  console.log(`  E-mail: ${email}`);
  console.log(`  Senha:  ${process.env.DEMO_PASSWORD ? '(a de DEMO_PASSWORD)' : password}`);
  console.log(`  ${TASKS.length + COMPLETED.length} tarefas (${COMPLETED.length} concluídas)`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});

// Servidor falso no formato da API do Ollama, só para os testes E2E.
// Responde de forma determinística, sem modelo: o objetivo é exercitar o fluxo completo
// (ferramentas, cartão de confirmação, trace) no navegador, não a qualidade das respostas.
import http from 'node:http';

const port = Number(process.argv[2] ?? 11500);

const call = (name, args = {}) => ({
  role: 'assistant',
  content: '',
  tool_calls: [{ function: { name, arguments: args } }],
});
const say = (content) => ({ role: 'assistant', content });

function reply(data) {
  const messages = data.messages ?? [];
  const last = messages.at(-1);
  const ask = [...messages].reverse().find((m) => m.role === 'user')?.content ?? '';

  // Roteador de intenção (saída estruturada).
  if (data.format) return say(JSON.stringify({ specialists: ['task'] }));

  if (last?.role === 'tool') {
    if (last.tool_name === 'listTasks') {
      const id = /"id":"([0-9a-f-]{36})"/.exec(last.content)?.[1];
      return id ? call('deleteTask', { taskId: id }) : say('Não encontrei essa tarefa.');
    }
    if (/NEEDS_CONFIRMATION|awaitingUserConfirmation/.test(last.content)) {
      return say('Preparei a exclusão. **Confirme no cartão abaixo** para eu executar.');
    }
    return say('Pronto! Fiz o que você pediu.');
  }
  if (/cri[ea].*estudar node/i.test(ask)) {
    return call('createTask', { title: 'Estudar Node.js', dueDate: 'amanhã' });
  }
  if (/apag|exclu/i.test(ask)) return call('listTasks', { query: 'conta' });
  return say('Olá! Posso criar, organizar e planejar suas tarefas.');
}

http
  .createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    res.setHeader('content-type', 'application/json');
    if (req.url === '/api/show') {
      res.end(JSON.stringify({ capabilities: ['completion', 'tools'] }));
      return;
    }
    const data = body ? JSON.parse(body) : {};
    res.end(
      JSON.stringify({
        model: data.model,
        message: reply(data),
        done: true,
        done_reason: 'stop',
        prompt_eval_count: 1500,
        eval_count: 30,
      }),
    );
  })
  .listen(port, '127.0.0.1');

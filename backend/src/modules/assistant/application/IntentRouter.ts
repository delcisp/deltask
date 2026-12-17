import type { LlmMessage, LlmRequest, LlmResponse } from './ports/LlmProvider.js';
import { extractJson } from './tools/definitions.js';
import type { Specialist } from './tools/types.js';

export type Route = Specialist | 'chat';

const ROUTES: readonly Route[] = ['task', 'priority', 'planning', 'chat'];

export const ROUTER_SCHEMA = {
  type: 'object',
  properties: {
    specialists: {
      type: 'array',
      items: { type: 'string', enum: ROUTES },
      minItems: 1,
      maxItems: 2,
    },
  },
  required: ['specialists'],
} as const;

const ROUTER_SYSTEM = [
  'Classifique o pedido do usuário para um gerenciador de tarefas. Responda só JSON.',
  'task = criar, editar, concluir, excluir, adiar ou buscar uma tarefa.',
  'priority = atrasadas, urgentes, prioridades, organizar a semana, resumo ou produtividade.',
  'planning = dividir um projeto ou objetivo em tarefas, planejar um período.',
  'chat = conversa sem ação (saudação, dúvida sobre o app).',
  'Se houver duas intenções, devolva as duas. Ex.: {"specialists":["task","priority"]}',
].join('\n');

/**
 * Roteamento por especialista (ai-agents.md §3, modo `routed`): uma chamada curta, sem
 * ferramentas, para o orquestrador enviar só 3 a 6 ferramentas a modelos pequenos.
 */
export async function routeIntent(
  userText: string,
  previous: LlmMessage | undefined,
  llm: (req: LlmRequest) => Promise<LlmResponse>,
): Promise<{ routes: Route[]; source: 'llm' | 'keywords' }> {
  const context =
    previous?.role === 'assistant' && previous.content
      ? `Última resposta do assistente: ${previous.content.slice(0, 300)}\n`
      : '';
  const res = await llm({
    system: ROUTER_SYSTEM,
    messages: [{ role: 'user', content: `${context}Pedido: ${userText}` }],
    toolChoice: 'none',
    responseSchema: ROUTER_SCHEMA as unknown as Record<string, unknown>,
    maxOutputTokens: 60,
    temperature: 0,
  });
  const parsed = extractJson(res.text) as { specialists?: unknown } | null;
  const list = Array.isArray(parsed?.specialists)
    ? parsed.specialists.filter((r): r is Route => ROUTES.includes(r as Route))
    : [];
  if (list.length) return { routes: [...new Set(list)].slice(0, 2), source: 'llm' };
  return { routes: routeByKeywords(userText), source: 'keywords' };
}

/** Reserva determinística quando o roteador devolve algo inválido. */
export function routeByKeywords(text: string): Route[] {
  const t = text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  const routes: Route[] = [];
  if (/divid|planej|plano|projeto|quebr|etapas|cronograma/.test(t)) routes.push('planning');
  if (/atrasad|urgent|priorid|organiz|resum|produtiv|importante|reorganiz/.test(t))
    routes.push('priority');
  if (
    /cri|adicion|marq|conclu|exclu|apag|remov|adi[ae]|mud|alter|edit|renome|busc|list|tarefa|lembr/.test(
      t,
    )
  ) {
    routes.push('task');
  }
  if (!routes.length)
    return /^(oi|ola|bom dia|boa tarde|boa noite|obrigad|valeu)\b/.test(t) ? ['chat'] : ['task'];
  return routes.slice(0, 2);
}

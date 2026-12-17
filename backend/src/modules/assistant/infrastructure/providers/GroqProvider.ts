import {
  stripReasoning,
  type LlmMessage,
  type LlmProvider,
  type LlmRequest,
  type LlmResponse,
  type ProviderCapabilities,
} from '../../application/ports/LlmProvider.js';
import { LlmProviderError } from '../../application/ports/LlmProvider.js';
import { callId, parseArgs, requestJson, type FetchLike } from './http.js';

export type GroqConfig = { apiKey: string; model: string; timeoutMs?: number; baseUrl?: string };

type OpenAiMessage = {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: { id: string; type: 'function'; function: { name: string; arguments: string } }[];
  tool_call_id?: string;
};

type ChatCompletion = {
  choices?: {
    message?: {
      content?: string | null;
      tool_calls?: { id: string; function: { name: string; arguments: string } }[];
    };
    finish_reason?: string;
  }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
};

/** Endpoint compatível com OpenAI (`/openai/v1/chat/completions`), sem SDK. */
export class GroqProvider implements LlmProvider {
  readonly id = 'groq' as const;
  readonly model: string;
  readonly timeoutMs: number;
  readonly smallModel = true;
  private readonly baseUrl: string;

  constructor(
    private readonly config: GroqConfig,
    private readonly fetchImpl: FetchLike = fetch,
  ) {
    this.model = config.model;
    this.timeoutMs = config.timeoutMs ?? 30_000;
    this.baseUrl = config.baseUrl ?? 'https://api.groq.com/openai/v1';
  }

  private get headers() {
    return { authorization: `Bearer ${this.config.apiKey}` };
  }

  async capabilities(signal?: AbortSignal): Promise<ProviderCapabilities> {
    try {
      await requestJson(
        this.fetchImpl,
        `${this.baseUrl}/models/${encodeURIComponent(this.model)}`,
        { method: 'GET', headers: this.headers },
        { timeoutMs: 5_000, signal, provider: 'Groq' },
      );
      // A listagem não informa suporte a ferramentas; os modelos indicados na doc suportam.
      return { online: true, supportsTools: true };
    } catch (error) {
      const auth = error instanceof LlmProviderError && error.kind === 'auth';
      return {
        online: false,
        supportsTools: false,
        reason: auth
          ? 'Chave do Groq inválida'
          : `Groq indisponível ou modelo ${this.model} inexistente`,
      };
    }
  }

  async generate(req: LlmRequest, signal: AbortSignal): Promise<LlmResponse> {
    const body: Record<string, unknown> = {
      model: this.model,
      messages: [{ role: 'system', content: req.system }, ...req.messages.map(toOpenAi)],
      temperature: req.temperature,
      max_completion_tokens: req.maxOutputTokens,
      ...reasoningParams(this.model),
    };
    if (req.tools?.length && req.toolChoice !== 'none') {
      body.tools = req.tools.map((tool) => ({
        type: 'function',
        function: { name: tool.name, description: tool.description, parameters: tool.parameters },
      }));
      body.tool_choice = 'auto';
    }
    if (req.responseSchema) {
      body.response_format = {
        type: 'json_schema',
        json_schema: { name: 'resposta', schema: req.responseSchema },
      };
    }
    const res = await requestJson<ChatCompletion>(
      this.fetchImpl,
      `${this.baseUrl}/chat/completions`,
      { headers: this.headers, body },
      { timeoutMs: this.timeoutMs, signal, provider: 'Groq' },
    );
    return fromOpenAi(res);
  }
}

/**
 * Raciocínio oculto (ai-agents.md §5). Nos gpt-oss o parâmetro é `include_reasoning`; nos
 * demais modelos de raciocínio, `reasoning_format: hidden` (docs do Groq, dez/2026).
 */
function reasoningParams(model: string): Record<string, unknown> {
  if (model.startsWith('openai/gpt-oss'))
    return { include_reasoning: false, reasoning_effort: 'low' };
  if (/qwen|deepseek/i.test(model)) return { reasoning_format: 'hidden' };
  return {};
}

function toOpenAi(message: LlmMessage): OpenAiMessage {
  if (message.role === 'user') return { role: 'user', content: message.content };
  if (message.role === 'tool') {
    return { role: 'tool', content: message.content, tool_call_id: message.toolCallId };
  }
  return {
    role: 'assistant',
    content: message.content,
    ...(message.toolCalls?.length && {
      tool_calls: message.toolCalls.map((call) => ({
        id: call.id,
        type: 'function' as const,
        function: { name: call.name, arguments: JSON.stringify(call.args ?? {}) },
      })),
    }),
  };
}

export function fromOpenAi(res: ChatCompletion): LlmResponse {
  const choice = res.choices?.[0];
  const toolCalls = (choice?.message?.tool_calls ?? []).map((call) => ({
    id: call.id || callId('groq'),
    name: call.function.name,
    args: parseArgs(call.function.arguments),
  }));
  const reason = choice?.finish_reason;
  return {
    text: stripReasoning(choice?.message?.content),
    toolCalls,
    usage: {
      inputTokens: res.usage?.prompt_tokens ?? 0,
      outputTokens: res.usage?.completion_tokens ?? 0,
    },
    finishReason: toolCalls.length
      ? 'tool_calls'
      : reason === 'length'
        ? 'length'
        : reason === 'content_filter'
          ? 'safety'
          : 'stop',
  };
}

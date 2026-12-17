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

export type OllamaConfig = {
  baseUrl: string;
  model: string;
  numCtx: number;
  keepAlive: string;
  timeoutMs: number;
};

type OllamaMessage = {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  tool_calls?: { function: { name: string; arguments: unknown } }[];
  tool_name?: string;
};

type OllamaChatResponse = {
  message?: {
    content?: string;
    thinking?: string;
    tool_calls?: { id?: string; function: { name: string; arguments: unknown } }[];
  };
  done_reason?: string;
  prompt_eval_count?: number;
  eval_count?: number;
};

/** Modelos até ~9B usam o perfil compacto e o roteamento por especialista. */
function isSmall(model: string): boolean {
  const match = /(\d+(?:\.\d+)?)b\b/i.exec(model);
  return !match || Number(match[1]) <= 9;
}

/** API nativa `/api/chat` (ai-providers.md §3): `format` com JSON Schema e `num_ctx`. */
export class OllamaProvider implements LlmProvider {
  readonly id = 'ollama' as const;
  readonly model: string;
  readonly timeoutMs: number;
  readonly smallModel: boolean;
  private thinking: boolean | undefined;

  constructor(
    private readonly config: OllamaConfig,
    private readonly fetchImpl: FetchLike = fetch,
  ) {
    this.model = config.model;
    this.timeoutMs = config.timeoutMs;
    this.smallModel = isSmall(config.model);
  }

  async capabilities(signal?: AbortSignal): Promise<ProviderCapabilities> {
    try {
      const show = await requestJson<{ capabilities?: string[] }>(
        this.fetchImpl,
        `${this.config.baseUrl}/api/show`,
        { body: { model: this.model } },
        { timeoutMs: 5_000, signal, provider: 'Ollama' },
      );
      const caps = show.capabilities ?? [];
      this.thinking = caps.includes('thinking');
      const supportsTools = caps.includes('tools');
      return {
        online: true,
        supportsTools,
        reason: supportsTools ? undefined : `O modelo ${this.model} não aceita ferramentas`,
      };
    } catch (error) {
      const notFound =
        error instanceof LlmProviderError &&
        error.kind === 'bad_request' &&
        /404/.test(error.message);
      return {
        online: false,
        supportsTools: false,
        reason: notFound
          ? `Modelo ${this.model} não encontrado. Rode: ollama pull ${this.model}`
          : 'Ollama não está rodando nesta máquina',
      };
    }
  }

  async generate(req: LlmRequest, signal: AbortSignal): Promise<LlmResponse> {
    if (this.thinking === undefined) await this.capabilities(signal);
    const body: Record<string, unknown> = {
      model: this.model,
      stream: false,
      keep_alive: this.config.keepAlive,
      messages: [{ role: 'system', content: req.system }, ...req.messages.map(toOllama)],
      options: {
        temperature: req.temperature,
        num_ctx: this.config.numCtx,
        num_predict: req.maxOutputTokens,
      },
    };
    // Raciocínio desligado: só envia `think` a modelos que o suportam (outros recusam o campo).
    if (this.thinking) body.think = false;
    if (req.tools?.length && req.toolChoice !== 'none') {
      body.tools = req.tools.map((tool) => ({
        type: 'function',
        function: { name: tool.name, description: tool.description, parameters: tool.parameters },
      }));
    }
    if (req.responseSchema) body.format = req.responseSchema;

    const res = await requestJson<OllamaChatResponse>(
      this.fetchImpl,
      `${this.config.baseUrl}/api/chat`,
      { body },
      { timeoutMs: this.timeoutMs, signal, provider: 'Ollama' },
    );
    return fromOllama(res);
  }
}

function toOllama(message: LlmMessage): OllamaMessage {
  if (message.role === 'user') return { role: 'user', content: message.content };
  if (message.role === 'tool') {
    return { role: 'tool', content: message.content, tool_name: message.name };
  }
  return {
    role: 'assistant',
    content: message.content ?? '',
    ...(message.toolCalls?.length && {
      tool_calls: message.toolCalls.map((call) => ({
        function: { name: call.name, arguments: call.args },
      })),
    }),
  };
}

export function fromOllama(res: OllamaChatResponse): LlmResponse {
  const toolCalls = (res.message?.tool_calls ?? []).map((call) => ({
    id: call.id ?? callId('ollama'),
    name: call.function.name,
    args: parseArgs(call.function.arguments),
  }));
  return {
    text: stripReasoning(res.message?.content),
    toolCalls,
    usage: { inputTokens: res.prompt_eval_count ?? 0, outputTokens: res.eval_count ?? 0 },
    finishReason: toolCalls.length
      ? 'tool_calls'
      : res.done_reason === 'length'
        ? 'length'
        : 'stop',
  };
}

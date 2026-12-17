/**
 * Porta neutra para os provedores de LLM (ai-providers.md §3). Os adaptadores convertem este
 * formato para o de cada API; nada do Ollama, do Gemini ou do Groq vaza para a aplicação.
 */
export type ProviderKey = 'ollama' | 'gemini' | 'groq' | 'fake';

export type JsonSchema = Record<string, unknown>;

export type ToolSpec = { name: string; description: string; parameters: JsonSchema };

export type LlmToolCall = { id: string; name: string; args: unknown };

export type LlmMessage =
  | { role: 'user'; content: string }
  | {
      role: 'assistant';
      content: string | null;
      toolCalls?: LlmToolCall[];
      /** Dados que o provedor exige de volta no turno seguinte (ex.: thought signatures). */
      providerItems?: unknown;
    }
  | { role: 'tool'; toolCallId: string; name: string; content: string };

export type LlmRequest = {
  system: string;
  messages: LlmMessage[];
  tools?: ToolSpec[];
  toolChoice?: 'auto' | 'none';
  /** Saída estruturada (roteador e planejamento). */
  responseSchema?: JsonSchema;
  maxOutputTokens: number;
  temperature: number;
};

export type FinishReason = 'stop' | 'tool_calls' | 'length' | 'safety' | 'error';

export type LlmResponse = {
  text: string | null;
  /** Argumentos ainda NÃO validados: sempre passam por normalização + Zod. */
  toolCalls: LlmToolCall[];
  usage: { inputTokens: number; outputTokens: number };
  finishReason: FinishReason;
  providerItems?: unknown;
};

export type ProviderCapabilities = {
  /** O modelo existe e respondeu. */
  online: boolean;
  supportsTools: boolean;
  reason?: string;
};

export interface LlmProvider {
  readonly id: ProviderKey;
  readonly model: string;
  /** Teto de tempo de uma chamada. */
  readonly timeoutMs: number;
  /** Modelos pequenos recebem só as ferramentas do especialista (ai-agents.md §3). */
  readonly smallModel: boolean;
  capabilities(signal?: AbortSignal): Promise<ProviderCapabilities>;
  generate(req: LlmRequest, signal: AbortSignal): Promise<LlmResponse>;
}

export type LlmErrorKind = 'rate_limited' | 'unavailable' | 'timeout' | 'auth' | 'bad_request';

/** Falha do provedor já classificada. A mensagem nunca contém a chave da API. */
export class LlmProviderError extends Error {
  constructor(
    readonly kind: LlmErrorKind,
    message: string,
    readonly retryAfterMs?: number,
  ) {
    super(message);
    this.name = 'LlmProviderError';
  }

  get retryable(): boolean {
    return this.kind === 'unavailable' || this.kind === 'timeout';
  }
}

/** Remove blocos de raciocínio que escaparem (ai-agents.md §5): nunca guardados nem exibidos. */
export function stripReasoning(text: string | null | undefined): string | null {
  if (!text) return null;
  const cleaned = text
    .replace(/<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/gi, '')
    .replace(/^[\s\S]*?<\/think(?:ing)?>/i, '')
    .trim();
  return cleaned || null;
}

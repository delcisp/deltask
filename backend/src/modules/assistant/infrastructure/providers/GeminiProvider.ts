import {
  ApiError,
  GoogleGenAI,
  type Content,
  type GenerateContentParameters,
  type Part,
} from '@google/genai';
import {
  LlmProviderError,
  stripReasoning,
  type LlmMessage,
  type LlmProvider,
  type LlmRequest,
  type LlmResponse,
  type ProviderCapabilities,
} from '../../application/ports/LlmProvider.js';
import { callId, retryAfter } from './http.js';

export type GeminiConfig = { apiKey: string; model: string; timeoutMs?: number };

type GeminiResult = {
  candidates?: { content?: Content; finishReason?: string }[];
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
};

/** O mínimo do SDK que usamos, para os testes injetarem um cliente falso. */
export interface GeminiClient {
  generateContent(params: GenerateContentParameters): Promise<GeminiResult>;
  getModel(model: string, signal?: AbortSignal): Promise<unknown>;
}

export function sdkClient(apiKey: string): GeminiClient {
  const ai = new GoogleGenAI({ apiKey });
  return {
    generateContent: (params) => ai.models.generateContent(params),
    getModel: (model, signal) => ai.models.get({ model, config: { abortSignal: signal } }),
  };
}

/** SDK oficial `@google/genai` (ai-providers.md §3). */
export class GeminiProvider implements LlmProvider {
  readonly id = 'gemini' as const;
  readonly model: string;
  readonly timeoutMs: number;
  readonly smallModel = false;

  constructor(
    config: GeminiConfig,
    private readonly client: GeminiClient = sdkClient(config.apiKey),
  ) {
    this.model = config.model;
    this.timeoutMs = config.timeoutMs ?? 30_000;
  }

  async capabilities(signal?: AbortSignal): Promise<ProviderCapabilities> {
    try {
      await this.client.getModel(this.model, signal);
      return { online: true, supportsTools: true };
    } catch (error) {
      const status = error instanceof ApiError ? error.status : undefined;
      return {
        online: false,
        supportsTools: false,
        reason:
          status === 400 || status === 401 || status === 403
            ? 'Chave do Gemini inválida'
            : status === 404
              ? `Modelo ${this.model} não encontrado no Gemini`
              : 'Gemini inacessível',
      };
    }
  }

  async generate(req: LlmRequest, signal: AbortSignal): Promise<LlmResponse> {
    const timeout = AbortSignal.timeout(this.timeoutMs);
    const params: GenerateContentParameters = {
      model: this.model,
      contents: toContents(req.messages),
      config: {
        systemInstruction: req.system,
        temperature: req.temperature,
        maxOutputTokens: req.maxOutputTokens,
        abortSignal: AbortSignal.any([signal, timeout]),
        thinkingConfig: thinkingConfig(this.model),
        ...(req.tools?.length &&
          req.toolChoice !== 'none' && {
            tools: [
              {
                functionDeclarations: req.tools.map((tool) => ({
                  name: tool.name,
                  description: tool.description,
                  parametersJsonSchema: tool.parameters,
                })),
              },
            ],
          }),
        ...(req.responseSchema && {
          responseMimeType: 'application/json',
          responseJsonSchema: req.responseSchema,
        }),
      },
    };
    try {
      return fromGemini(await this.client.generateContent(params));
    } catch (error) {
      if (signal.aborted && !timeout.aborted) throw error;
      throw classify(error, timeout.aborted);
    }
  }
}

/** Raciocínio no mínimo e nunca devolvido (ai-agents.md §5). */
function thinkingConfig(model: string) {
  if (model.startsWith('gemini-2.5')) return { includeThoughts: false, thinkingBudget: 0 };
  if (model.startsWith('gemma')) return undefined;
  return { includeThoughts: false, thinkingLevel: 'MINIMAL' as never };
}

function classify(error: unknown, timedOut: boolean): LlmProviderError {
  if (timedOut) return new LlmProviderError('timeout', 'Gemini não respondeu a tempo');
  if (error instanceof ApiError) {
    if (error.status === 429) {
      return new LlmProviderError('rate_limited', 'Cota do Gemini esgotada', retryAfterFrom(error));
    }
    if (error.status === 401 || error.status === 403) {
      return new LlmProviderError('auth', `Chave do Gemini recusada (${error.status})`);
    }
    if (error.status >= 500) {
      return new LlmProviderError('unavailable', `Gemini com erro ${error.status}`);
    }
    return new LlmProviderError('bad_request', `Gemini recusou o pedido (${error.status})`);
  }
  return new LlmProviderError('unavailable', 'Gemini inacessível');
}

function retryAfterFrom(error: ApiError): number | undefined {
  const match = /retry in ([\d.]+)s/i.exec(error.message);
  return match ? retryAfter(match[1]!) : undefined;
}

export function toContents(messages: LlmMessage[]): Content[] {
  const contents: Content[] = [];
  for (const message of messages) {
    if (message.role === 'user') {
      contents.push({ role: 'user', parts: [{ text: message.content }] });
    } else if (message.role === 'assistant') {
      // As thought signatures precisam voltar exatamente como vieram no mesmo turno.
      const raw = message.providerItems as Part[] | undefined;
      const parts: Part[] = raw?.length
        ? raw
        : [
            ...(message.content ? [{ text: message.content }] : []),
            ...(message.toolCalls ?? []).map((call) => ({
              functionCall: { name: call.name, args: (call.args ?? {}) as Record<string, unknown> },
            })),
          ];
      if (parts.length) contents.push({ role: 'model', parts });
    } else {
      const part: Part = {
        functionResponse: { name: message.name, response: { content: message.content } },
      };
      // Respostas de várias chamadas do mesmo turno vão juntas num único conteúdo do usuário.
      const last = contents.at(-1);
      if (last?.role === 'user' && last.parts?.every((p) => p.functionResponse)) {
        last.parts.push(part);
      } else {
        contents.push({ role: 'user', parts: [part] });
      }
    }
  }
  return contents;
}

export function fromGemini(res: GeminiResult): LlmResponse {
  const candidate = res.candidates?.[0];
  const parts = candidate?.content?.parts ?? [];
  const text = parts
    .filter((part) => part.text && !part.thought)
    .map((part) => part.text)
    .join('');
  const toolCalls = parts
    .filter((part) => part.functionCall?.name)
    .map((part) => ({
      id: part.functionCall!.id ?? callId('gemini'),
      name: part.functionCall!.name!,
      args: part.functionCall!.args ?? {},
    }));
  const reason = candidate?.finishReason;
  return {
    text: stripReasoning(text),
    toolCalls,
    usage: {
      inputTokens: res.usageMetadata?.promptTokenCount ?? 0,
      outputTokens: res.usageMetadata?.candidatesTokenCount ?? 0,
    },
    finishReason: toolCalls.length
      ? 'tool_calls'
      : reason === 'MAX_TOKENS'
        ? 'length'
        : reason && reason !== 'STOP'
          ? 'safety'
          : 'stop',
    // Partes sem os pensamentos em texto, mas com as assinaturas (exigidas pela API).
    providerItems: parts
      .filter((part) => !(part.thought && part.text))
      .map((part) => ({ ...part })),
  };
}

import type {
  LlmProvider,
  LlmRequest,
  LlmResponse,
  ProviderCapabilities,
  ProviderKey,
} from '../../application/ports/LlmProvider.js';

export type FakeStep = LlmResponse | Error | ((req: LlmRequest) => LlmResponse | Error);

/**
 * Provedor roteirizado para os testes (custo zero, determinístico). Cada `generate` consome o
 * próximo passo do roteiro e registra a requisição recebida.
 */
export class FakeLlmProvider implements LlmProvider {
  readonly requests: LlmRequest[] = [];
  readonly timeoutMs = 5_000;
  private script: FakeStep[] = [];
  caps: ProviderCapabilities = { online: true, supportsTools: true };

  constructor(
    readonly id: ProviderKey = 'fake',
    readonly model = 'fake-model',
    readonly smallModel = false,
  ) {}

  queue(...steps: FakeStep[]): this {
    this.script.push(...steps);
    return this;
  }

  reset(): void {
    this.script = [];
    this.requests.length = 0;
  }

  get pending(): number {
    return this.script.length;
  }

  async capabilities(): Promise<ProviderCapabilities> {
    return this.caps;
  }

  async generate(req: LlmRequest): Promise<LlmResponse> {
    this.requests.push(structuredClone(req));
    const step = this.script.shift();
    if (!step) throw new Error('FakeLlmProvider: roteiro vazio');
    const result = typeof step === 'function' ? step(req) : step;
    if (result instanceof Error) throw result;
    return result;
  }
}

export function text(content: string): LlmResponse {
  return {
    text: content,
    toolCalls: [],
    usage: { inputTokens: 100, outputTokens: 20 },
    finishReason: 'stop',
  };
}

let seq = 0;
export function call(name: string, args: unknown = {}): LlmResponse {
  return calls([name, args]);
}

export function calls(...items: [string, unknown][]): LlmResponse {
  return {
    text: null,
    toolCalls: items.map(([name, args]) => ({ id: `call_${++seq}`, name, args })),
    usage: { inputTokens: 100, outputTokens: 20 },
    finishReason: 'tool_calls',
  };
}

export function json(value: unknown): LlmResponse {
  return text(JSON.stringify(value));
}

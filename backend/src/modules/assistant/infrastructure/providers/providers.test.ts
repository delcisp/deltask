import { describe, expect, it, vi } from 'vitest';
import { LlmProviderError, type LlmRequest } from '../../application/ports/LlmProvider.js';
import geminiToolCalls from './fixtures/gemini-tool-calls.json' with { type: 'json' };
import groqToolCalls from './fixtures/groq-tool-calls.json' with { type: 'json' };
import ollamaText from './fixtures/ollama-text-think.json' with { type: 'json' };
import ollamaToolCalls from './fixtures/ollama-tool-calls.json' with { type: 'json' };
import { fromGemini, GeminiProvider, toContents, type GeminiClient } from './GeminiProvider.js';
import { fromOpenAi, GroqProvider } from './GroqProvider.js';
import { fromOllama, OllamaProvider } from './OllamaProvider.js';

// Fixtures no formato documentado de cada API. Nenhum teste chama a rede.

const req: LlmRequest = {
  system: 'sistema',
  messages: [
    { role: 'user', content: 'oi' },
    {
      role: 'assistant',
      content: null,
      toolCalls: [{ id: 'c1', name: 'listTasks', args: { query: 'x' } }],
    },
    {
      role: 'tool',
      toolCallId: 'c1',
      name: 'listTasks',
      content: '<dados_do_usuario>{}</dados_do_usuario>',
    },
  ],
  tools: [
    { name: 'listTasks', description: 'lista', parameters: { type: 'object', properties: {} } },
  ],
  maxOutputTokens: 100,
  temperature: 0.2,
};

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

describe('Ollama', () => {
  it('converte várias tool calls com argumentos em objeto', () => {
    const res = fromOllama(ollamaToolCalls);
    expect(res.toolCalls.map((c) => [c.name, c.args])).toEqual([
      ['listTasks', { query: 'documentação' }],
      ['getOverdueTasks', {}],
    ]);
    expect(res.finishReason).toBe('tool_calls');
    expect(res.usage).toEqual({ inputTokens: 1830, outputTokens: 41 });
  });

  it('remove blocos <think> do texto', () => {
    expect(fromOllama(ollamaText).text).toBe('Criei a tarefa **Estudar Node.js** para amanhã.');
  });

  it('envia ferramentas, think=false só para modelos com raciocínio e o histórico no formato nativo', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ capabilities: ['completion', 'tools', 'thinking'] }))
      .mockResolvedValueOnce(jsonResponse(ollamaText));
    const provider = new OllamaProvider(
      {
        baseUrl: 'http://localhost:11434',
        model: 'qwen3.5:9b',
        numCtx: 8192,
        keepAlive: '10m',
        timeoutMs: 1000,
      },
      fetchImpl,
    );
    await provider.generate(req, new AbortController().signal);
    const body = JSON.parse(fetchImpl.mock.calls[1]![1].body as string);
    expect(fetchImpl.mock.calls[1]![0]).toBe('http://localhost:11434/api/chat');
    expect(body).toMatchObject({
      model: 'qwen3.5:9b',
      stream: false,
      think: false,
      options: { num_ctx: 8192 },
    });
    expect(body.messages[0]).toEqual({ role: 'system', content: 'sistema' });
    expect(body.messages[2].tool_calls[0].function).toEqual({
      name: 'listTasks',
      arguments: { query: 'x' },
    });
    expect(body.messages[3]).toMatchObject({ role: 'tool', tool_name: 'listTasks' });
    expect(provider.smallModel).toBe(true);
  });

  it('informa modelo sem suporte a ferramentas e Ollama desligado', async () => {
    const noTools = new OllamaProvider(
      { baseUrl: 'http://x', model: 'gemma3:12b', numCtx: 8192, keepAlive: '1m', timeoutMs: 1000 },
      vi.fn().mockResolvedValue(jsonResponse({ capabilities: ['completion'] })),
    );
    expect(await noTools.capabilities()).toMatchObject({ online: true, supportsTools: false });
    expect(noTools.smallModel).toBe(false);
    const off = new OllamaProvider(
      { baseUrl: 'http://x', model: 'm', numCtx: 8192, keepAlive: '1m', timeoutMs: 1000 },
      vi.fn().mockRejectedValue(new TypeError('fetch failed')),
    );
    expect(await off.capabilities()).toMatchObject({
      online: false,
      reason: 'Ollama não está rodando nesta máquina',
    });
  });
});

describe('Groq', () => {
  it('converte argumentos em string JSON', () => {
    const res = fromOpenAi(groqToolCalls);
    expect(res.toolCalls).toEqual([
      {
        id: 'call_abc',
        name: 'createTask',
        args: { title: 'Estudar Node.js', dueDate: '2026-12-18' },
      },
    ]);
    expect(res.usage).toEqual({ inputTokens: 2100, outputTokens: 35 });
  });

  it('oculta o raciocínio do gpt-oss e não vaza a chave em erros', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(groqToolCalls))
      .mockResolvedValueOnce(
        jsonResponse({ error: { message: 'Rate limit' } }, 429, { 'retry-after': '7' }),
      );
    const provider = new GroqProvider(
      { apiKey: 'gsk_segredo', model: 'openai/gpt-oss-20b' },
      fetchImpl,
    );
    await provider.generate(req, new AbortController().signal);
    const body = JSON.parse(fetchImpl.mock.calls[0]![1].body as string);
    expect(body).toMatchObject({ include_reasoning: false, tool_choice: 'auto' });
    expect(body.messages[2].tool_calls[0].function.arguments).toBe('{"query":"x"}');
    expect(body.messages[3]).toMatchObject({ role: 'tool', tool_call_id: 'c1' });

    const error = await provider
      .generate(req, new AbortController().signal)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(LlmProviderError);
    expect(error).toMatchObject({ kind: 'rate_limited', retryAfterMs: 7000 });
    expect(String((error as Error).message)).not.toContain('gsk_segredo');
  });
});

describe('Gemini', () => {
  it('ignora o texto de pensamento e guarda as thought signatures para o turno seguinte', () => {
    const res = fromGemini(geminiToolCalls);
    expect(res.text).toBeNull();
    expect(res.toolCalls.map((c) => c.name)).toEqual(['listTasks', 'getOverdueTasks']);
    const items = res.providerItems as { thoughtSignature?: string; text?: string }[];
    expect(items).toHaveLength(2);
    expect(items[0]!.thoughtSignature).toBe('c2lnbmF0dXJhLTE=');
    expect(items.some((p) => p.text)).toBe(false);
  });

  it('devolve as partes originais do modelo e agrupa respostas de ferramentas', () => {
    const res = fromGemini(geminiToolCalls);
    const contents = toContents([
      { role: 'user', content: 'oi' },
      {
        role: 'assistant',
        content: null,
        toolCalls: res.toolCalls,
        providerItems: res.providerItems,
      },
      { role: 'tool', toolCallId: 'a', name: 'listTasks', content: 'r1' },
      { role: 'tool', toolCallId: 'b', name: 'getOverdueTasks', content: 'r2' },
    ]);
    expect(contents).toHaveLength(3);
    expect(contents[1]!.parts![0]!.thoughtSignature).toBe('c2lnbmF0dXJhLTE=');
    expect(contents[2]!.parts).toHaveLength(2);
  });

  it('configura raciocínio mínimo, ferramentas e o sinal de cancelamento', async () => {
    const client: GeminiClient = {
      generateContent: vi.fn().mockResolvedValue(geminiToolCalls),
      getModel: vi.fn(),
    };
    const provider = new GeminiProvider({ apiKey: 'k', model: 'gemini-3.1-flash-lite' }, client);
    await provider.generate(req, new AbortController().signal);
    const params = vi.mocked(client.generateContent).mock.calls[0]![0];
    expect(params.config).toMatchObject({
      systemInstruction: 'sistema',
      thinkingConfig: { includeThoughts: false, thinkingLevel: 'MINIMAL' },
    });
    const tool = params.config!.tools![0] as { functionDeclarations: { name: string }[] };
    expect(tool.functionDeclarations[0]!.name).toBe('listTasks');
    expect(params.config!.abortSignal).toBeInstanceOf(AbortSignal);
  });
});

# Deltask: Provedores de IA sem custo (AI Provider)

> Fase 1. Status: **proposta, aguardando aprovação**. Responsáveis: AI & Agent Engineer, com revisão de Security e Architect.
> Pesquisa feita em 17/12/2026 e conferida em 18/12/2026 (Fase 6), sem mudanças. Os planos gratuitos mudam sem aviso: **os números abaixo são referência, não garantia**. A fonte de verdade é o painel de cada provedor (links na §5).

> **Fase 4:** adaptadores em `backend/src/modules/assistant/infrastructure/providers`. Variáveis finais em `backend/.env.example`. Avaliação de modelos: `npm run eval -w backend -- --provider=ollama` (ver README). Ajustes no [ADR-014](decisions/ADR-014-ajustes-da-fase-4.md).

## 1. Decisão em uma frase

O Deltask roda **inteiro e de graça com Ollama na sua máquina**. Gemini (chave gratuita do Google AI Studio) é a opção de nuvem recomendada quando você quiser respostas melhores ou não tiver hardware. Groq fica como alternativa opcional. Nenhuma funcionalidade depende de API paga, e a OpenAI e a Anthropic não fazem parte do produto.

| Provedor                        | Papel                                                         | Custo                        | Precisa de cartão? | Privacidade                                                                                                                                        |
| ------------------------------- | ------------------------------------------------------------- | ---------------------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Ollama** (local)              | Padrão de desenvolvimento, testes de avaliação e demo offline | Zero (só energia e hardware) | Não                | Os dados não saem da máquina                                                                                                                       |
| **Gemini API** (plano gratuito) | Padrão recomendado para a demo em nuvem                       | Zero dentro das cotas        | Não                | ⚠️ No plano gratuito, o Google informa que o conteúdo **pode ser usado para melhorar os produtos** dele. A tela de Configurações mostra esse aviso |
| **Groq** (plano gratuito)       | Alternativa opcional e fallback                               | Zero dentro das cotas        | Não                | Conferir os termos vigentes antes de usar com dados reais                                                                                          |

## 2. Limites gratuitos observados (dezembro de 2026)

### 2.1 Gemini API

O Google não publica mais os números na documentação: a página de rate limits (atualizada em 28/10/2026) manda consultar **aistudio.google.com/rate-limit**, porque os limites variam por projeto e por modelo. Valores levantados em fontes secundárias em out–dez/2026, para um projeto gratuito:

| Família                           | RPM | RPD      | TPM      | Leitura para o Deltask                                                                                             |
| --------------------------------- | --- | -------- | -------- | ------------------------------------------------------------------------------------------------------------------ |
| Gemini **Flash** (3.x / 2.5)      | ~5  | **~20**  | ~250 mil | Bom em function calling, mas 20 requisições por dia dão só **cerca de 8 mensagens no chat**. Não serve como padrão |
| Gemini **Flash-Lite** (3.1 / 3.5) | ~15 | **~500** | ~250 mil | **Padrão recomendado:** cerca de 150 a 250 mensagens por dia                                                       |
| Gemma 4 (via Gemini API)          | ~30 | ~14.400  | n/d      | Candidato a avaliar na Fase 4 (suporte a ferramentas a confirmar)                                                  |
| Pro (3.x)                         | 0   | 0        | 0        | Indisponível no gratuito                                                                                           |

Modelos com plano gratuito segundo a página de preços: `gemini-3.5-flash`, `gemini-3.1-flash-lite`, `gemini-3-flash-preview`, `gemini-2.5-flash`, `gemini-2.5-flash-lite`, `gemini-2.5-pro` (com cota zero em alguns projetos) e Gemma 4. **O ID do modelo é sempre configurado por variável de ambiente**, porque essa lista muda a cada poucos meses.

### 2.2 Groq

A página de rate limits mostra, por modelo, cerca de **10 RPM, 100 RPD, 8 mil TPM e 200 mil TPD** para `openai/gpt-oss-20b`, `openai/gpt-oss-120b` e `qwen/qwen3.8-27b` (a tabela mistura os planos Free e Developer, então trate como teto).

O limite que pesa é o de **8 mil tokens por minuto**: uma mensagem do Deltask com as 12 ferramentas usa de 3 a 5 mil tokens por chamada e de 2 a 3 chamadas. Ou seja, cerca de **uma mensagem por minuto** e, com 90 a 100 requisições por dia, **20 a 25 mensagens por dia**. Por isso o Groq usa o perfil compacto (§4), o `QuotaGuard` reserva os tokens estimados da execução inteira antes de começar, e ele é opcional.

### 2.3 Ollama

Sem cotas nem cobrança. O limite é o hardware (§6). A API `/api/chat` aceita `tools` (JSON Schema), devolve `tool_calls` (inclusive várias por resposta, dependendo do modelo) e aceita `format` com JSON Schema para saída estruturada. O endpoint `/api/show` informa as `capabilities` do modelo, inclusive `tools`, o que permite verificar automaticamente se o modelo escolhido serve.

## 3. A camada AI Provider

```ts
// backend/src/modules/assistant/application/ports/LlmProvider.ts
interface LlmProvider {
  readonly id: 'ollama' | 'gemini' | 'groq' | 'fake';
  capabilities(): Promise<ProviderCapabilities>; // tools, structuredOutput, parallelToolCalls, contextWindow
  generate(req: LlmRequest, signal: AbortSignal): Promise<LlmResponse>;
}

type LlmRequest = {
  system: string;
  messages: LlmMessage[]; // formato interno, neutro (user | assistant | tool)
  tools?: ToolSpec[]; // nome, descrição, JSON Schema (gerado do Zod)
  toolChoice?: 'auto' | 'none';
  responseSchema?: JsonSchema; // saída estruturada (Planning, roteamento)
  maxOutputTokens: number;
  temperature: number; // 0.2 por padrão: mais previsível com ferramentas
};

type LlmResponse = {
  text: string | null;
  toolCalls: { id: string; name: string; args: unknown }[]; // args ainda NÃO validados
  usage: { inputTokens: number; outputTokens: number };
  finishReason: 'stop' | 'tool_calls' | 'length' | 'safety' | 'error';
  raw?: { providerItems?: unknown }; // dados que o provedor exige de volta (ex.: thought signatures do Gemini)
};
```

| Adaptador         | Implementação                                                             | Por quê                                                                                                                                                       |
| ----------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `OllamaProvider`  | `fetch` na API nativa `/api/chat`                                         | Sem dependência; a API nativa expõe `format` (JSON Schema), `options.num_ctx` e `keep_alive`, que o endpoint compatível com OpenAI não expõe por completo     |
| `GeminiProvider`  | SDK oficial `@google/genai`                                               | Lida com o formato próprio do Gemini (function declarations, `thoughtSignature` que precisa voltar no turno seguinte, `responseSchema`) e com mudanças da API |
| `GroqProvider`    | `fetch` no endpoint compatível com OpenAI (`/openai/v1/chat/completions`) | API estável e simples; evita mais um SDK                                                                                                                      |
| `FakeLlmProvider` | Roteiro em memória                                                        | Todos os testes automatizados (custo zero, determinístico)                                                                                                    |

**Seleção:** `ProviderRegistry` monta só os provedores configurados no `.env`. A ordem de escolha é: preferência do usuário (Configurações) → `AI_PROVIDER` → nenhum (o chat mostra como configurar). Em caso de cota esgotada ou provedor fora do ar, usa `AI_FALLBACK_PROVIDER` se existir e avisa na resposta ("respondido pelo modelo local").

**Verificação de compatibilidade:** no boot e em `GET /assistant/providers`, cada adaptador checa se o modelo configurado existe e aceita ferramentas (Ollama: `/api/show` → `capabilities` contém `tools`; Gemini e Groq: listagem de modelos + chamada de sonda opcional `npm run ai:probe`). Um provedor sem suporte a ferramentas aparece como "indisponível para o assistente" em vez de falhar no meio da conversa.

### Variáveis de ambiente

```env
# Provedor padrão e fallback (ollama | gemini | groq)
AI_PROVIDER=ollama
AI_FALLBACK_PROVIDER=

# Ollama (local)
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=qwen3.5:9b
OLLAMA_NUM_CTX=8192
OLLAMA_KEEP_ALIVE=10m

# Gemini (chave gratuita do Google AI Studio)
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.1-flash-lite

# Groq (opcional)
GROQ_API_KEY=
GROQ_MODEL=openai/gpt-oss-20b

# Cotas locais (evitam bater no limite do provedor; 0 = sem limite)
AI_GEMINI_RPM=12
AI_GEMINI_RPD=450
AI_GROQ_RPM=8
AI_GROQ_RPD=90
AI_GROQ_TPM=7000
AI_USER_MESSAGES_PER_DAY=100
```

Todas as chaves ficam **só no backend**, validadas com Zod no boot. O frontend nunca recebe chave nem URL de provedor; ele só vê `{ id, model, status, quotaToday }`.

## 4. Perfis de contexto por provedor

Modelos pequenos e cotas apertadas exigem contexto menor. O `ContextBuilder` usa um perfil por provedor (sobrescrevível por env):

| Perfil     | Usado em                                       | Orçamento de histórico | Ferramentas enviadas                                                               | Saídas de ferramenta antigas              |
| ---------- | ---------------------------------------------- | ---------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------- |
| `standard` | Gemini, Ollama acima de 9B (ex.: `gemma3:12b`) | ~6 mil tokens          | As 12                                                                              | Truncadas após 2 turnos                   |
| `compact`  | Groq, Ollama até 9B                            | ~2,5 mil tokens        | Só as do especialista escolhido (`AI_TOOL_STRATEGY=routed`, ver `ai-agents.md` §3) | Removidas após 1 turno (fica só o resumo) |

## 5. Como configurar

> Passo a passo atualizado em [`guides/configurar-ia.md`](guides/configurar-ia.md).

**Ollama (recomendado para começar)**

1. Instale pelo site oficial (ollama.com/download) para Windows, macOS ou Linux.
2. `ollama pull qwen3.5:9b` (ou o modelo indicado na tabela da §6 para o seu hardware).
3. Confira se o modelo aceita ferramentas: `ollama show qwen3.5:9b` deve listar `tools` em _Capabilities_.
4. No `.env` do backend: `AI_PROVIDER=ollama` e `OLLAMA_MODEL=...`.
5. Em Docker: o backend acessa o Ollama do host por `http://host.docker.internal:11434` (no Linux, com `extra_hosts: host.docker.internal:host-gateway`). Mantenha o Ollama ouvindo só em `127.0.0.1`: ele não tem autenticação.

**Gemini**

1. Entre em aistudio.google.com com uma conta Google e crie uma chave em _Get API key_. Não pede cartão.
2. Confira as cotas do seu projeto em aistudio.google.com/rate-limit e ajuste `AI_GEMINI_RPM`/`AI_GEMINI_RPD` um pouco abaixo delas.
3. No `.env`: `AI_PROVIDER=gemini`, `GEMINI_API_KEY=...`, `GEMINI_MODEL=...`.
4. Não coloque dados sensíveis reais no plano gratuito (ver §1).

**Groq**

1. Crie a conta em console.groq.com e gere uma chave.
2. Confira os limites em console.groq.com/settings/limits.
3. No `.env`: `GROQ_API_KEY=...` e, se quiser como reserva, `AI_FALLBACK_PROVIDER=groq`.

## 6. Hardware para o Ollama (estimativas a validar na Fase 4)

O uso de memória é aproximadamente o tamanho do arquivo do modelo mais 1 a 3 GB de cache de contexto com `num_ctx=8192`. Uma mensagem do Deltask envia de 2 a 4 mil tokens de prompt por chamada e faz 2 ou 3 chamadas.

| Máquina                                   | Modelo sugerido (Q4)                         | Tempo estimado por mensagem | Observação                                                                |
| ----------------------------------------- | -------------------------------------------- | --------------------------- | ------------------------------------------------------------------------- |
| Notebook só com CPU, 8 GB de RAM          | `granite4.2:3b` (~2,2 GB)                    | 30 a 90 s                   | Funciona para demonstrar, mas é lento e erra mais. Use o perfil `compact` |
| CPU com 16 GB de RAM, sem GPU             | `granite4.2:3b` ou `granite4.2:8b` (~5,3 GB) | 20 a 60 s                   | O gargalo é processar o prompt em CPU                                     |
| GPU com 8 GB de VRAM (ex.: RTX 3060/4060) | `qwen3.5:9b` (~6,6 GB) ou `granite4.2:8b`    | 4 a 10 s                    | **Configuração recomendada**                                              |
| Apple Silicon com 16 GB                   | `qwen3.5:9b`                                 | 6 a 15 s                    | Memória unificada ajuda                                                   |
| GPU com 16 GB ou mais                     | `gemma3:12b`, `bonsai-2:27b`                 | 4 a 10 s                    | Melhor qualidade local                                                    |

Esses modelos foram escolhidos de listas públicas de modelos com suporte a ferramentas (nov/2026). **A escolha final sai do conjunto de avaliação da Fase 4**: adotamos o menor modelo que acertar pelo menos 90% das escolhas de ferramenta e argumentos. Se nenhum modelo local passar no seu hardware, o caminho é o Gemini gratuito.

## 7. Riscos específicos e mitigação

| Risco                                                                  | Mitigação                                                                                                                                                                                 |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Modelo local pequeno escolhe a ferramenta errada ou inventa argumentos | Schemas planos e curtos, roteamento por especialista (menos ferramentas por chamada), validação Zod com 1 retentativa usando a mensagem de erro, temperatura baixa, conjunto de avaliação |
| Cota do Gemini muda ou é reduzida                                      | Modelo e cotas por env, `QuotaGuard` local, fallback para Ollama, aviso claro na UI                                                                                                       |
| Formatos diferentes de function calling entre provedores               | Formato interno neutro + testes de contrato por adaptador com respostas gravadas (fixtures), sem chamar a API                                                                             |
| Dados no plano gratuito do Gemini usados para treino                   | Aviso em Configurações e no README; Ollama como padrão                                                                                                                                    |
| Provedor fora do ar                                                    | Circuit breaker; o resto do app continua funcionando sem IA                                                                                                                               |

# Configurar a IA (sem custo)

O Deltask AI funciona com três provedores, todos sem custo. Basta um. O resto do app funciona sem nenhum.

| Provedor                    | Onde roda       | Precisa de                           | Bom para                           |
| --------------------------- | --------------- | ------------------------------------ | ---------------------------------- |
| **Ollama** (padrão)         | Na sua máquina  | 8 GB de RAM ou mais; GPU ajuda muito | Privacidade total e uso sem limite |
| **Gemini** (plano gratuito) | Nuvem do Google | Conta Google, sem cartão             | Respostas melhores sem hardware    |
| **Groq** (plano gratuito)   | Nuvem da Groq   | Conta Groq, sem cartão               | Reserva (fallback)                 |

As chaves ficam só no `backend/.env`, que nunca vai para o Git. Depois de mudar o `.env`, reinicie a API (`npm run dev` de novo, ou `docker compose up -d` no Compose).

## Ollama

1. Instale pelo site oficial: [ollama.com/download](https://ollama.com/download).
2. Baixe um modelo com suporte a ferramentas:

   ```bash
   ollama pull qwen3.5:9b
   ollama show qwen3.5:9b      # "tools" precisa aparecer em Capabilities
   ```

3. No `backend/.env`:

   ```bash
   AI_PROVIDER=ollama
   OLLAMA_MODEL=qwen3.5:9b
   ```

**Qual modelo usar.** Depende do hardware. A tabela completa está em [`ai-providers.md` §6](../ai-providers.md#6-hardware-para-o-ollama-estimativas-a-validar-na-fase-4).

| Máquina                                 | Modelo                             | Tempo por mensagem (estimado) |
| --------------------------------------- | ---------------------------------- | ----------------------------- |
| GPU com 8 GB ou Apple Silicon com 16 GB | `qwen3.5:9b`                       | 4 a 15 s                      |
| Só CPU, 16 GB de RAM                    | `granite4.2:8b` ou `granite4.2:3b` | 20 a 60 s                     |
| Só CPU, 8 GB de RAM                     | `granite4.2:3b`                    | 30 a 90 s (lento, erra mais)  |

Sem GPU, o Gemini costuma ser a melhor experiência.

**Com Docker Compose.** A API do Compose procura o Ollama em `http://host.docker.internal:11434`.

- **Mac e Windows (Docker Desktop):** funciona com o Ollama instalado normalmente na máquina.
- **Linux:** o Ollama do host escuta só em `127.0.0.1` e o contêiner não o alcança. Use o Ollama em contêiner, que já está no Compose:

  ```bash
  OLLAMA_BASE_URL=http://ollama:11434 docker compose --profile ollama up -d
  docker compose exec ollama ollama pull qwen3.5:9b
  ```

  Para não repetir a variável, crie um arquivo `.env` na raiz do repositório com `OLLAMA_BASE_URL=http://ollama:11434` (ele também fica fora do Git). Esse contêiner roda só em CPU; para usar a GPU, siga a [documentação da imagem `ollama/ollama`](https://hub.docker.com/r/ollama/ollama).

Não exponha o Ollama na rede (`OLLAMA_HOST=0.0.0.0`): ele não tem autenticação.

## Gemini

1. Entre em [aistudio.google.com](https://aistudio.google.com) e crie uma chave em **Get API key**. Não pede cartão.
2. No `backend/.env`:

   ```bash
   AI_PROVIDER=gemini
   GEMINI_API_KEY=sua-chave
   GEMINI_MODEL=gemini-3.1-flash-lite
   ```

3. Confira as cotas do seu projeto em [aistudio.google.com/rate-limit](https://aistudio.google.com/rate-limit) e deixe `AI_GEMINI_RPM` e `AI_GEMINI_RPD` um pouco abaixo delas.

⚠️ **Privacidade:** no plano gratuito, o Google pode usar o conteúdo enviado para melhorar os produtos dele. Não use dados sensíveis reais. A tela de Configurações mostra esse aviso.

## Groq

1. Crie a conta em [console.groq.com](https://console.groq.com) e gere uma chave.
2. No `backend/.env`:

   ```bash
   GROQ_API_KEY=sua-chave
   AI_FALLBACK_PROVIDER=groq      # ou AI_PROVIDER=groq para usar como principal
   ```

O limite de 8 mil tokens por minuto dá cerca de uma mensagem por minuto. Por isso o Groq funciona melhor como reserva.

## Reserva e escolha por usuário

- `AI_FALLBACK_PROVIDER` responde quando o provedor principal está fora do ar ou sem cota. A troca só acontece antes de qualquer ação ser executada, para nada ser feito duas vezes.
- Em **Configurações → Provedores**, cada usuário escolhe entre os provedores que o servidor tem configurados.
- `AI_USER_MESSAGES_PER_DAY` limita mensagens por usuário por dia (padrão: 100).

## Limites gratuitos (conferidos em 18/12/2026)

Os planos gratuitos mudam sem aviso. O painel de cada provedor é a fonte de verdade.

| Provedor             | Limite                                              | Na prática                   |
| -------------------- | --------------------------------------------------- | ---------------------------- |
| Ollama               | Nenhum                                              | Limitado só pelo hardware    |
| Gemini Flash-Lite    | ~15 por minuto, ~500 por dia (varia por projeto)    | 150 a 250 mensagens por dia  |
| Gemini Flash         | ~5 por minuto, ~20 por dia                          | Cerca de 8 mensagens por dia |
| Groq (`gpt-oss-20b`) | 10 por minuto, 100 por dia, 8 mil tokens por minuto | 20 a 25 mensagens por dia    |

O Google não publica mais números fixos: mostra as cotas de cada projeto no AI Studio. Detalhes e fontes em [`ai-providers.md`](../ai-providers.md).

## Avaliar um modelo

Cerca de 40 pedidos em português, sem tocar nas suas tarefas:

```bash
npm run eval -w backend -- --provider=ollama
npm run eval -w backend -- --provider=gemini --yes   # gasta cerca de 120 requisições da cota
```

Um modelo serve como padrão se acertar pelo menos 90%.

## Problemas comuns

| Sintoma                                       | Solução                                                                                                                             |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Assistente diz que o Ollama está indisponível | Confira se ele está rodando (`ollama list`) e se `OLLAMA_BASE_URL` aponta para ele. No Compose em Linux, use o perfil `ollama`      |
| Aviso de que o modelo não aceita ferramentas  | Escolha um modelo com `tools` em `ollama show <modelo>`                                                                             |
| Resposta demora mais de um minuto             | Modelo grande para o hardware. Use um menor ou o Gemini. O limite é `OLLAMA_TIMEOUT_MS` (120 s)                                     |
| Aviso de cota esgotada                        | Espere a renovação (Gemini: meia-noite no horário do Pacífico) ou configure `AI_FALLBACK_PROVIDER`                                  |
| Gemini responde 400 ou 404                    | O modelo mudou de nome. Veja a lista atual em [ai.google.dev](https://ai.google.dev/gemini-api/docs/models) e ajuste `GEMINI_MODEL` |

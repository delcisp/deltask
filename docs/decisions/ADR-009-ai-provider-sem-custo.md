# ADR-009: Camada AI Provider com Ollama, Gemini gratuito e Groq, sem API paga

- Status: Proposto · Data: 2026-12-17

## Contexto

O projeto não pode depender de serviços pagos. Desenvolvimento, testes e demo local precisam ser gratuitos. Pesquisa de 17/12/2026 (`ai-providers.md` §2): Gemini Flash no plano gratuito tem cerca de 20 requisições por dia; Flash-Lite cerca de 500; Groq cerca de 100 por dia e 8 mil tokens por minuto; Ollama não tem cota. No plano gratuito do Gemini, o conteúdo pode ser usado pelo Google para melhorar produtos.

## Alternativas

1. Só Gemini: melhor qualidade, mas cota baixa, exige conta Google e não respeita privacidade.
2. Só Ollama: grátis e privado, mas depende do hardware e a qualidade cai em modelos pequenos.
3. Camada de provedores com os três, formato interno neutro, provedor por env e por preferência do usuário, fallback e cotas locais.

## Decisão

Opção 3. `OllamaProvider` (`fetch` na API nativa), `GeminiProvider` (`@google/genai`), `GroqProvider` (`fetch` no endpoint compatível com OpenAI) e `FakeLlmProvider` (testes). Padrões: Ollama em desenvolvimento local; Gemini Flash-Lite como opção de nuvem; Groq opcional. Os IDs dos modelos e as cotas ficam em variáveis de ambiente. Verificação de suporte a ferramentas no boot.

## Consequências

- Custo zero em todos os cenários; troca de provedor sem mexer em agentes ou regras.
- Os testes nunca chamam rede.
  − Três adaptadores para manter, com testes de contrato baseados em fixtures gravadas.
  − Os schemas e prompts precisam funcionar no menor denominador comum (modelos de 3 a 9B), o que exige ferramentas planas e roteamento por especialista.

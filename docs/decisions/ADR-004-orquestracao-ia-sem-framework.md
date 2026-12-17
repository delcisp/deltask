# ADR-004: Orquestração de IA com loop próprio, sem framework de agentes

- Status: Proposto · Data: 2026-12-17 · Revisado para o requisito de custo zero

## Contexto

Um orquestrador, três especialistas e 12 ferramentas. Requisitos: testes determinísticos sem chamar APIs, troca de provedor (Ollama, Gemini, Groq), controle fino de segurança, cotas gratuitas e funcionamento com modelos locais pequenos.

## Alternativas avaliadas

1. **LangGraph.js:** grafo com estado e checkpoints; sofisticado demais para essa escala e traz a árvore do LangChain.
2. **Google ADK (TS):** excelente com Gemini, mas Ollama e Groq ficam como cidadãos de segunda classe, o que fere a independência de provedor.
3. **Vercel AI SDK:** multi-provedor oficial para Google e Groq; o Ollama depende de provider da comunidade. O padrão multiagente, as confirmações e o trace seriam escritos à mão do mesmo jeito.
4. **Loop próprio** atrás da interface `LlmProvider`, com guardas (iterações, duplicidade, cotas, timeouts, circuit breaker) e trace.

## Decisão

Opção 4. Especialistas são módulos com instruções e ferramentas próprias. Chamadas extras ao LLM só no `IntentRouter` (opcional, para modelos pequenos), no Planning (decomposição) e no Priority (justificativa, com alternativa em template).

## Motivos

Nenhum framework traz benefício demonstrável nessa escala, e todos adicionariam dependências e abstração. O loop tem cerca de 300 linhas, 100% testáveis com `FakeLlmProvider`.

## Revisão futura

Reavaliar o Vercel AI SDK se os três adaptadores próprios ficarem caros de manter, ou o LangGraph se surgirem fluxos longos com estado durável e várias etapas de aprovação.

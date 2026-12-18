# Architecture Decision Records

| ADR                                             | Título                                                  | Status              |
| ----------------------------------------------- | ------------------------------------------------------- | ------------------- |
| [001](ADR-001-modular-monolith.md)              | Modular Monolith com camadas por módulo                 | Proposto            |
| [002](ADR-002-composition-root-manual.md)       | DI por composition root manual                          | Proposto            |
| [003](ADR-003-contratos-zod-compartilhados.md)  | Contratos Zod compartilhados                            | Proposto            |
| [004](ADR-004-orquestracao-ia-sem-framework.md) | Orquestração de IA com loop próprio                     | Proposto (revisado) |
| [005](ADR-005-sessao-jwt-refresh-rotativo.md)   | JWT curto + refresh rotativo                            | Proposto            |
| [006](ADR-006-prisma-7.md)                      | Prisma 7.x com PostgreSQL 17                            | Proposto            |
| [007](ADR-007-confirmacao-fora-do-llm.md)       | Confirmação fora do LLM                                 | Proposto            |
| [008](ADR-008-datas-e-fusos.md)                 | Datas e fusos                                           | Proposto            |
| [009](ADR-009-ai-provider-sem-custo.md)         | AI Provider: Ollama, Gemini gratuito, Groq              | Proposto            |
| [010](ADR-010-notificacoes-in-process.md)       | Notificações com job in-process                         | Proposto            |
| [011](ADR-011-activity-trace-factual.md)        | Activity Trace baseado em fatos                         | Proposto            |
| [012](ADR-012-typescript-6.md)                  | TypeScript 6.0 em vez de 7.0 na v1                      | Aceito              |
| [013](ADR-013-node-22.md)                       | Node.js 22.22+ como versão mínima                       | Aceito              |
| [014](ADR-014-ajustes-da-fase-4.md)             | Ajustes de implementação do assistente                  | Aceito              |
| [015](ADR-015-ajustes-da-fase-5.md)             | Decisões da Fase 5 (qualidade)                          | Aceito              |
| [016](ADR-016-entrega-docker-e-demo.md)         | Docker Compose completo, conta demo e hospedagem adiada | Aceito              |
| [017](ADR-017-demo-online-conteiner-unico.md)   | Demo online em contêiner único (Render + Neon)          | Aceito              |

Formato: Contexto → Alternativas → Decisão → Consequências. Um ADR aceito não é editado; mudanças geram um ADR novo que o substitui.

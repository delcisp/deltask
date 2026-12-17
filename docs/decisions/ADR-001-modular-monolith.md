# ADR-001: Modular Monolith em TypeScript com camadas por módulo

- Status: Proposto · Data: 2026-12-17

## Contexto

Um produto de um único usuário por conta, com cinco domínios (auth, users, tasks, analytics, assistant), equipe pequena e foco em portfólio.

## Alternativas

1. **MVC simples:** rápido de fazer, mas mistura regra de negócio e HTTP e dificulta reutilizar casos de uso pelo agente.
2. **Microsserviços (incluindo um serviço de IA em Python):** isolamento forte, mas duplica deploy, CI, autenticação e contratos sem uma necessidade de escala real.
3. **Modular Monolith com camadas (presentation, application, domain, infrastructure) dentro de cada módulo:** um único deploy e fronteiras explícitas.

## Decisão

Opção 3. Os módulos se comunicam só pelo `index.ts` público, o que é verificado pelo ESLint (`no-restricted-imports`). DDD leve: entidade `Task` com invariantes e objetos de valor; sem CQRS nem event sourcing.

## Consequências

- Os casos de uso servem tanto ao REST quanto às ferramentas de IA, com uma única fonte de regras.
- O `assistant` pode ser extraído no futuro.
  − Exige disciplina de imports, garantida pelo lint.

# ADR-003: Contratos com schemas Zod compartilhados (`@deltask/shared`)

- Status: Proposto · Data: 2026-12-17

## Alternativas

1. Tipos gerados do OpenAPI para o frontend (openapi-typescript).
2. Duplicar tipos nos dois lados.
3. Schemas Zod num pacote de workspace, usados pelo backend (validação), pelo frontend (formulários e parse de respostas) e pelo gerador OpenAPI (`@asteasolutions/zod-to-openapi`).

## Decisão

Opção 3, com npm workspaces.

## Consequências

- Uma única fonte de verdade; o Swagger nunca fica defasado.
- As mensagens de validação são as mesmas no cliente e no servidor.
  − O pacote compartilhado não pode importar nada de Node ou do browser. Fica restrito a Zod e enums.
  − Os schemas das ferramentas de IA são **separados** dos schemas REST: precisam ser planos e curtos para modelos pequenos (flags `clearDueDate` em vez de `null` com significado). Um adaptador normaliza os argumentos (remove `null` e strings vazias) antes do Zod e do caso de uso.

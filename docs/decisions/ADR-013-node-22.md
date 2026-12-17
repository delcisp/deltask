# ADR-013: Node.js 22.22+ como versão mínima

- Status: Aceito · Data: 2026-12-17

## Contexto

O plano citava Node 26. As dependências escolhidas exigem no mínimo: React Router 8 (`>=22.22`), lint-staged 17 (`>=22.22.1`), jsdom 31 (`^22.22.2`), Vitest 5 (`^22.12`), Prisma 7 (`^22.12`).

## Decisão

`engines.node >=22.22.0` e `.nvmrc` 22.22. O CI roda em Node 22 e 24 para garantir as duas LTS em uso.

## Consequências

- Quem tem uma LTS recente instalada consegue rodar sem trocar de versão.

# ADR-012: TypeScript 6.0 em vez de 7.0 na v1

- Status: Aceito · Data: 2026-12-17

## Contexto

Em 17/12/2026, o `typescript` 7.0.2 (compilador nativo) é o `latest` do npm. Porém o `typescript-eslint` 8.76 declara suporte a `typescript >=4.8.4 <6.1.0`. O risco R7 do roadmap previa esse cenário.

## Decisão

Fixar `typescript` em `~6.0.3` em todo o monorepo.

## Consequências

- Lint com regras de tipo funcionando e sem avisos de versão.
  − Compilação mais lenta que no TS 7. Migramos quando o `typescript-eslint` suportar o 7, num ADR novo.

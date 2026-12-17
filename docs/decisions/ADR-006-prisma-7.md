# ADR-006: Prisma ORM 7.x (não 8 RC) com PostgreSQL 17

- Status: Proposto · Data: 2026-12-17

## Contexto

Em 17/12/2026, a tag `latest` do npm do `prisma` aponta para `8.0.0-rc.43`, mas o Prisma 8 ainda não é GA e muda a arquitetura (migrations em TS, Postgres como extensão). `@prisma/client` 7.10.1 é a versão estável, com suporte por 12 meses.

## Decisão

Fixar `prisma` e `@prisma/client` em 7.10.x, com o generator `prisma-client`, `prisma.config.ts` e o driver adapter `@prisma/adapter-pg`. As constraints que o schema não expressa (CHECK, índices parciais e trigram) ficam em migrations SQL manuais.

## Consequências

Migração para o 8 avaliada quando ele for GA, num ADR próprio.

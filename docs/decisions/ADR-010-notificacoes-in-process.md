# ADR-010: Notificações internas com job in-process e deduplicação no banco

- Status: Proposto · Data: 2026-12-17

## Alternativas

1. BullMQ + Redis: robusto, mas exige mais um serviço.
2. `pg-boss` (fila no Postgres): bom, mas é uma dependência a mais para um único job periódico.
3. `setInterval` no backend a cada 5 min, protegido por `pg_try_advisory_lock`, com `dedupeKey` único por usuário. Eventos (tarefa concluída, ação do agente) geram a notificação dentro da transação do caso de uso.

## Decisão

Opção 3. O frontend consulta `/notifications` a cada 60 s (TanStack Query).

## Consequências

- Zero serviço externo, idempotente, seguro com várias instâncias.
  − Atraso de até 5 min nos avisos de vencimento e de até 60 s na interface. Aceitável para tarefas pessoais. Se precisar de tempo real, SSE entra na v2.

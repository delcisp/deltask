# ADR-008: Datas em UTC, fuso IANA por usuário, date-fns 4 + @date-fns/tz

- Status: Proposto · Data: 2026-12-17

## Decisão

- `timestamptz` no banco; a API aceita e retorna ISO 8601 com offset.
- `User.timezone` (IANA, validado com `Intl.supportedValuesOf('timeZone')`).
- Agregações por dia usam `AT TIME ZONE` no SQL.
- O LLM recebe data e hora atuais no fuso do usuário. O `DateResolver` valida o resultado.
- `dueDate` só com dia (`YYYY-MM-DD`) é gravado com `dueHasTime = false` como 12:00 UTC daquela data e sempre exibido como a data, sem conversão. Assim, mudar o fuso no perfil não move tarefas de dia inteiro. Uma tarefa de dia inteiro fica atrasada a partir das 00:00 do dia seguinte, no fuso atual do usuário.

## Motivo

`date-fns-tz` está sem manutenção desde 2024; `@date-fns/tz` (TZDate) é o caminho oficial para o date-fns 4.

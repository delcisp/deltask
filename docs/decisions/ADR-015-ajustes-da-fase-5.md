# ADR-015: Decisões da Fase 5 (qualidade)

- **Status:** Aceito
- **Data:** 17/12/2026
- **Relacionados:** ADR-007, ADR-010, ADR-014

## Contexto

A Fase 5 revisou segurança, desempenho e acessibilidade e incluiu testes E2E. A revisão encontrou pontos que pediam ajuste no código, no design system e no processo de testes. Este ADR registra o que mudou e por quê. Os resultados estão em [`quality-report.md`](../quality-report.md).

## Alternativas consideradas

- **Confirmação expirada:** manter 409 para tudo ou separar "expirada" (410) de "já resolvida" (409).
- **Notificações do assistente:** gravar direto pelo repositório do assistente (como na Fase 4) ou passar pelo módulo `notifications`.
- **Retenção:** limpeza manual documentada, `pg_cron` ou job in-process.
- **Streaming de tokens:** implementar SSE agora ou manter requisição e resposta na v1.

## Decisões

1. **410 `PENDING_ACTION_EXPIRED` para confirmação vencida ou substituída.** 409 `PENDING_ACTION_CLOSED` fica só para ação já aprovada ou rejeitada. O cliente diferencia "chegou tarde" de "já foi feito".
2. **Notificações `AGENT_ACTION` passam por `NotificationService.notify`.** O módulo `assistant` recebe um `AgentActionNotifier` injetado no `container.ts` e não grava mais na tabela de outro módulo. Isso respeita a fronteira de módulos do ADR-001.
3. **`RetentionJob` in-process, a cada 24 h.** Apaga tarefas na lixeira há mais de 30 dias, notificações lidas há mais de 30 dias e histórico do assistente (execuções, logs, ações pendentes, uso de LLM) com mais de 90 dias. Cada módulo expõe seu próprio `purge*`; uma falha não interrompe as outras. Segue o modelo do ADR-010 e não depende de extensão do Postgres.
4. **Cache de `Intl.DateTimeFormat` por fuso.** Criar o formatador era o custo dominante do calendário (p95 de 126 ms para 19 ms com 10 mil tarefas).
5. **Contraste dos tokens `danger` e `info`.** Os valores anteriores falhavam no axe (WCAG 2.1 AA, 4,5:1) sobre `surface` em textos pequenos. Claro: `#b91c1c` e `#1d4ed8`. Escuro: `#fca5a5` e `#93c5fd`.
6. **`SegmentedControl` em vez de `Tabs` sem painel.** Período do dashboard e modo do calendário eram abas sem `tabpanel`, o que o axe aponta como ARIA inválido. Agora são um grupo de rádios (Radix ToggleGroup) com rótulo.
7. **Chat do painel carregado sob demanda.** O `ChatView` sai do bundle inicial (de 20,6 kB para 15,9 kB gzip no chunk principal). O foco vai para a caixa de mensagem depois que o chunk monta.
8. **E2E com Playwright contra banco próprio e Ollama simulado.** `deltask_e2e`, mock determinístico do Ollama e três tamanhos de tela (360, 768 e 1280 px). Nenhuma chamada a LLM real em CI: custo zero e resultado estável.
9. **Bench de consultas fora da suíte.** `npm run bench -w backend` exige um banco com "bench" no nome, porque apaga e recria os dados. Não roda em CI; é executado manualmente quando consultas ou índices mudam.
10. **Streaming de tokens fica para a v2.** O assistente roda um loop de ferramentas e o texto final costuma ser curto. O tempo de espera vem das chamadas ao modelo, não da resposta. Streaming exigiria SSE pelo proxy, cancelamento no meio de ferramentas e reconciliação com o cartão de confirmação. O indicador "Deltask AI está pensando…" com aviso após 10 s continua.

## Consequências

- Clientes da API precisam tratar 410 na confirmação (a interface já trata).
- O banco não cresce indefinidamente em instalações locais de longa duração.
- Mudanças de cor afetam `danger` e `info` em todo o produto; a tabela de tokens em `design-system.md` foi atualizada.
- O CI ganhou um job `e2e` (cerca de 2 minutos) e a checagem `check:bundle`.

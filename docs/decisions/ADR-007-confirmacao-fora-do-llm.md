# ADR-007: Confirmação de ações destrutivas e em lote fora do LLM (PendingAction)

- Status: Proposto · Data: 2026-12-17

## Alternativas

1. O modelo pergunta "confirma?" e executa ao receber "sim": vulnerável a prompt injection e a interpretações erradas.
2. Uma ferramenta `confirmAction` chamável pelo modelo: o modelo ainda conseguiria se autoconfirmar.
3. O backend cria uma `PendingAction` com prévia e expiração; a execução acontece só via endpoint REST autenticado, acionado pelo clique no cartão da UI.

## Decisão

Opção 3, aplicada a `deleteTask`, `reorganizeTasks` e `createTaskPlan`, e a qualquer alteração de mais de uma tarefa.

## Consequências

- Garantia forte de RN-08 e RN-09, independente do comportamento do modelo.
  − Mais um passo de UX. É aceitável: são operações raras e de alto impacto.

# ADR-014: Ajustes de implementação do assistente (Fase 4)

- **Status:** Aceito
- **Data:** 17/12/2026
- **Relacionados:** ADR-004, ADR-007, ADR-009, ADR-011

## Contexto

A Fase 4 implementou o plano de `ai-agents.md` e `ai-providers.md`. Alguns pontos ficaram mais simples ou mais seguros do que o plano previa, e precisam ficar registrados.

## Decisões

1. **Justificativas de prioridade só por template.** O `PriorityScorer` gera o motivo de cada sugestão ("Subir de média para alta: vence amanhã"). A chamada extra ao LLM para redigir justificativas não foi implementada: o template já cumpre a RN-12, é determinístico e não gasta cota. O `reorganizeTasks` só **sobe** prioridades; nunca baixa uma escolha do usuário.
2. **Resumo da conversa só extrativo.** As mensagens que saem da janela viram uma lista de pedidos e ações (`ContextBuilder`). O modo `AI_SUMMARY_MODE=llm` ficou para depois.
3. **Fallback só antes da primeira ferramenta.** Se o provedor falha depois de uma ferramenta já ter rodado, a execução termina com uma mensagem clara e lista o que já foi feito. Trocar de modelo no meio do turno arriscaria repetir uma gravação.
4. **Timeout não é repetido.** Erros 5xx e de rede têm 2 retentativas com backoff; um timeout (até 120 s no Ollama) não, para não dobrar a espera.
5. **`DateResolver` aceita palavras comuns.** Além de `AAAA-MM-DD` e ISO, aceita "hoje", "amanhã", dias da semana, `dd/mm[/aaaa]` e data/hora sem fuso (interpretada no fuso do usuário). Modelos pequenos erram contas de calendário; resolver no servidor é mais confiável. Expressões vagas ("semana que vem") continuam gerando `AMBIGUOUS_DATE`.
6. **Confirmação responde com mensagem do assistente gerada por template**, não com uma mensagem `TOOL`: assim ela aparece no chat e no histórico da conversa. O texto vem só do resultado real ("Pronto: 3 tarefas criadas.").
7. **Lote atômico no módulo `tasks` (`applyBatch`).** As ações confirmadas rodam numa única transação, com checagem de `updatedAt` de cada alvo (409 `TASK_CHANGED`). A gravação direta do agente (a única permitida sem clique) usa o mesmo caminho.
8. **Trace gravado ao fim da execução.** Os passos ficam em memória durante o turno e são persistidos juntos no fim (inclusive em erro). Os passos de confirmação são acrescentados depois, na mesma execução.
9. **Cotas contadas a partir de `LlmUsage`.** O `QuotaGuard` consulta o banco em vez de manter contadores em memória: sobrevive a reinícios sem reidratação. A cota diária do Gemini usa a meia-noite do Pacífico; as demais, UTC.
10. **IDs de provedor em maiúsculas na API** (`OLLAMA`, `GEMINI`, `GROQ`), iguais ao enum do banco e à preferência do usuário.
11. **Fixtures dos adaptadores escritas a partir da documentação** de cada API, porque o ambiente de desenvolvimento não tinha Ollama nem chaves. Elas devem ser trocadas por respostas reais gravadas assim que houver acesso.
12. **Limite diário por usuário conta execuções, não mensagens.** Mensagens são apagadas com a conversa; execuções (`AgentRun`) ficam. Assim, excluir conversas não zera o limite.
13. **Uma operação por tarefa em cada pedido.** Se o modelo tenta alterar de novo uma tarefa já gravada ou já no cartão, a ferramenta devolve `LIMIT_REACHED` e pede para combinar as mudanças numa só chamada. Sem isso, a segunda operação sempre falharia com `TASK_CHANGED` na confirmação.
14. **Delimitador à prova de aninhamento.** `stripDelimiter` repete até estabilizar e `wrapData` escapa `<` e `>` dentro do JSON, para nenhum texto do usuário fechar o bloco `<dados_do_usuario>`.

## Consequências

- Menos chamadas ao LLM por mensagem e comportamento mais previsível com modelos locais.
- O plano original continua válido como direção; os itens 1 e 2 podem voltar como melhoria opcional.

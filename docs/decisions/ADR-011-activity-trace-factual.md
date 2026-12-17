# ADR-011: AI Activity Trace baseado em fatos registrados pelo backend

- Status: Proposto · Data: 2026-12-17

## Alternativas

1. Pedir ao modelo que descreva os passos que seguiu: barato de fazer, mas pode ser inventado, expõe raciocínio e muda a cada provedor.
2. Mostrar o raciocínio interno do modelo (thinking): proibido pelo briefing e nem todo provedor fornece.
3. O backend grava cada passo (`AgentRun` + `AgentLog`) quando ele acontece: intenção, delegação, ferramenta, validação, confirmação, execução e resposta, com resumos gerados por template.

## Decisão

Opção 3. `AgentLog` passa a ser o passo do trace (mantém os campos do briefing e ganha `runId`, `agent`, `stepType`, `summary`).

## Consequências

- O trace é confiável, auditável e igual em todos os provedores.
- Serve ao mesmo tempo para auditoria (RN-13) e para a tela de Histórico.
  − As frases do trace são mais simples do que uma narração do modelo.

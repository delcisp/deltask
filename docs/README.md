# Deltask: Planejamento técnico (Fase 1), versão sem custos de IA

Status: Fases 1 a 5 concluídas; Fase 6 (Entrega) em revisão. Este índice começou como o planejamento da Fase 1.

Esta versão substitui o planejamento anterior, que usava a API paga da OpenAI. A arquitetura geral, o banco, a segurança da sessão e o Design System foram reaproveitados. A parte de IA foi refeita para rodar de graça com Ollama, Gemini (plano gratuito) e Groq.

| Documento                              | Conteúdo                                                                                                                                                                            |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [requirements.md](requirements.md)     | Escopo, requisitos funcionais (incluindo notificações, histórico, configurações e provedores), transições de status, as 17 regras de negócio rastreadas e requisitos não funcionais |
| [architecture.md](architecture.md)     | Debate entre os agentes e decisões, camadas, estrutura de pastas, fluxo, frontend, segurança, stack e versões                                                                       |
| [database.md](database.md)             | Schema Prisma completo (inclui `AgentRun`, `Notification`, preferências), constraints SQL, índices, transações, idempotência e retenção                                             |
| [api.md](api.md)                       | Contratos REST, formato de erros e respostas do assistente                                                                                                                          |
| [ai-agents.md](ai-agents.md)           | Orquestrador, especialistas, as 12 ferramentas, contexto, confirmação, AI Activity Trace, guardas e testes                                                                          |
| [ai-providers.md](ai-providers.md)     | Ollama, Gemini e Groq: limites gratuitos (dez/2026), camada AI Provider, variáveis de ambiente, configuração e hardware                                                             |
| [security.md](security.md)             | Ameaças e controles da API, da sessão e do agente; segredos, logs, privacidade e checklist de testes                                                                                |
| [design-system.md](design-system.md)   | Identidade visual, tokens com contraste verificado, componentes e telas                                                                                                             |
| [roadmap.md](roadmap.md)               | Fases 2 a 6, dependências, riscos, custos (zero) e critérios de aceitação                                                                                                           |
| [decisions/](decisions/README.md)      | ADRs 001–016                                                                                                                                                                        |
| [quality-report.md](quality-report.md) | Relatório de qualidade da Fase 5: segurança, desempenho, acessibilidade e E2E                                                                                                       |
| [guides/](guides/instalacao.md)        | Guias de instalação, configuração da IA, uso e demo roteirizada                                                                                                                     |
| [hospedagem.md](hospedagem.md)         | Avaliação de hospedagem gratuita (proposta)                                                                                                                                         |

## O que mudou em relação ao plano anterior

1. **IA sem custo:** camada AI Provider com Ollama (padrão local), Gemini gratuito (nuvem) e Groq (opcional). Saíram OpenAI, preços em dólar e teto de gasto; entraram cotas por provedor, fallback e verificação de suporte a ferramentas (ADR-009).
2. **Projetado para modelos pequenos:** ferramentas com schemas planos, roteamento opcional por especialista, tabela de datas no prompt, pontuação de prioridade e distribuição de datas determinísticas.
3. **Escopo do briefing completo:** notificações internas (ADR-010), Histórico, Configurações com escolha de provedor e AI Activity Trace factual (ADR-011).
4. **Documentos novos:** `api.md`, `security.md` e `ai-providers.md`.
5. **Fase 6 (Entrega)** separada da Fase 5.

## Processo seguido

1. Inspeção do repositório `delcisp/deltask`: está **vazio** (sem commits). Não há código anterior para preservar.
2. Pesquisa das cotas gratuitas e da documentação de Gemini, Groq e Ollama em 17/12/2026.
3. Revisão de cada especialidade sobre o plano anterior e registro das divergências e decisões (`architecture.md` §1).
4. Revisão independente (Code Reviewer + Security + AI) do pacote revisado. Ela encontrou 2 bloqueadores, 11 correções e 12 ajustes menores, e **todos foram incorporados**. Os principais:
   - Orçamento de escrita por turno que conta também criações, com as gravações excedentes agrupadas em um único cartão de confirmação.
   - Janela de 30 s do refresh token implementável (token irmão na mesma família).
   - Tarefas de dia inteiro que só ficam atrasadas à meia-noite do fuso do usuário.
   - `Task.idempotencyKey` com unicidade.
   - Raciocínio dos modelos desligado e nunca exibido.
   - Bloqueio de imagens no chat (exfiltração).
   - Prazo total por mensagem e reserva de cota no Groq.
5. O schema Prisma de `database.md` foi validado com `prisma validate` (Prisma 7.10.1): válido. A validação corrigiu os enums escritos em uma linha, que o plano anterior tinha e que não compilavam.

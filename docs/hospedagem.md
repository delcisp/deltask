# Avaliação de hospedagem gratuita (Fase 6)

> **Status: decidido em 18/12/2026, Opção B.** A preparação está no [ADR-017](decisions/ADR-017-demo-online-conteiner-unico.md) e o passo a passo em [`guides/deploy.md`](guides/deploy.md). Nada foi contratado nem publicado por mim. Pesquisa feita em 18/12/2026; planos gratuitos mudam sem aviso.

## O que um deploy público do Deltask precisa

1. **Uma origem só** para frontend e API. O cookie de refresh é `SameSite=Strict` (ADR-005). Subdomínios de plataformas como `onrender.com` contam como sites diferentes, então frontend e API em serviços separados quebrariam a sessão.
2. **PostgreSQL** com as extensões que as migrations usam (`pg_trgm`, `unaccent`).
3. **Um provedor de IA na nuvem.** O Ollama não cabe em nenhum plano gratuito. Sobra o Gemini gratuito, com as cotas de um único projeto divididas entre todos os visitantes.
4. **Um processo sempre de pé** para os jobs (notificações a cada 5 min, retenção diária). Em plano que dorme, os jobs só rodam enquanto alguém usa o app.

## Opções avaliadas

| Serviço                                                 | Para quê                      | Plano gratuito                                         | Pontos de atenção                                                                                    |
| ------------------------------------------------------- | ----------------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| Render                                                  | API + frontend (um contêiner) | 512 MB, 750 h/mês, sem cartão                          | Dorme após 15 min sem tráfego; acorda em ~1 min. O Postgres gratuito do Render **expira em 30 dias** |
| [Koyeb](https://www.koyeb.com/docs/reference/instances) | API + frontend                | 1 instância, 512 MB, 0,1 vCPU                          | Dorme após 1 h; 0,1 vCPU deixa o bcrypt e as respostas lentas                                        |
| Fly.io                                                  | API + frontend                | Só com cartão (plano de US$ 5)                         | Exige cartão; passar do crédito vira cobrança. **Descartado** (custo)                                |
| Railway                                                 | API + frontend                | US$ 1/mês de crédito após o trial                      | Não sustenta um serviço Node ligado. **Descartado**                                                  |
| [Neon](https://neon.com/docs/introduction/free-plan)    | PostgreSQL                    | 1 GB por projeto, 100 CU-h/mês, sem prazo de expiração | Suspende após 5 min parado (volta em menos de 1 s). Suporta `pg_trgm` e `unaccent`                   |
| Cloudflare Pages / Netlify / Vercel                     | Só o frontend                 | Generosos                                              | Frontend em outro domínio quebra o cookie (item 1). **Descartados** para este app                    |

Fontes: documentação do Koyeb e do Neon (linkadas acima) e, para Render, Fly.io, Railway e as hospedagens de frontend, o comparativo [flaviocopes.com/hosting-free-tiers](https://flaviocopes.com/hosting-free-tiers/) (set/2026).

## Recomendação

**Opção A (recomendada para portfólio): continuar só local.** O README tem GIF, screenshots e o passo a passo com `docker compose up`. Não há contas para criar, chaves expostas nem dados de visitantes num plano gratuito que treina modelos.

**Opção B: demo pública com Render + Neon + Gemini.** Custo zero, com estas condições:

- **Contas:** você cria as contas no Render, no Neon e no Google AI Studio. Eu não crio contas nem guardo chaves.
- **Mudança de código (pequena):** em produção, a API passa a servir também o build do frontend, para ficar numa origem só. Hoje quem faz isso no Compose é o nginx. Seria um ADR novo.
- **Riscos que ficam:**
  - A primeira visita depois de 15 min sem uso espera cerca de 1 minuto.
  - As cotas do Gemini são divididas entre todos os visitantes.
  - O Google pode usar as conversas para treinar modelos.
  - Seria preciso um aviso na tela de cadastro e um limite baixo por usuário (por exemplo, 20 mensagens por dia).
- **Jobs:** só rodam com o serviço acordado. Para uma demo, isso é aceitável.

Koyeb + Neon é uma variação da Opção B que dorme menos, mas tem CPU bem menor.

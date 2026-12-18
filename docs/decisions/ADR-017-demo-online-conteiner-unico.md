# ADR-017: Demo online em contêiner único (Render + Neon + Gemini)

- **Status:** Aceito
- **Data:** 18/12/2026
- **Relacionados:** ADR-005, ADR-009, ADR-016

## Contexto

Você aprovou preparar uma demo pública gratuita com Render, Neon e Gemini ([`hospedagem.md`](../hospedagem.md)). O frontend e a API precisam estar na mesma origem, porque o cookie de refresh é `SameSite=Strict` (ADR-005). No Compose (ADR-016), quem junta os dois é o nginx. No plano gratuito do Render, um serviço privado para a API não é gratuito, e o `preDeployCommand` também não.

## Alternativas consideradas

- nginx e Node no mesmo contêiner, com um supervisor de processos.
- Frontend num site estático e API em outro serviço, mudando o cookie para `SameSite=None`.
- A API servindo o build do frontend quando configurada.

## Decisões

1. **A API serve o frontend quando `WEB_DIST_DIR` está definido** (`middleware/serveWeb.ts`):
   - `/assets` sai com cache longo e `immutable`;
   - as outras rotas fora de `/api` devolvem o `index.html` sem cache;
   - um asset inexistente cai no 404 da API.

   Os arquivos são servidos antes do rate limit global, para carregar a página não gastar a cota da API. Sem a variável, nada muda: o desenvolvimento e o Compose continuam iguais.

2. **CSP com o hash do script inline do tema**, calculado do `index.html` na subida. `script-src` não ganha `'unsafe-inline'`.
3. **`WEB_ORIGIN` cai para `RENDER_EXTERNAL_URL`** quando não é informado. O Render define essa variável com a URL pública do serviço.
4. **Imagem própria (`deploy/Dockerfile`)** com o frontend embutido. Ela aplica as migrations na subida (`prisma migrate deploy && node dist/server.js`), porque o plano gratuito não tem passo de pré-deploy. O engine do Prisma é baixado no build, porque em runtime o processo roda como o usuário `node`.
5. **Build de demo pública (`VITE_PUBLIC_DEMO=true`)** mostra um aviso no cadastro e no login: não usar dados reais, o Gemini gratuito pode usar as mensagens, e as contas podem ser apagadas.
6. **Limites de demo no `render.yaml`:**
   - 20 mensagens do assistente por usuário por dia;
   - cotas locais do Gemini um pouco abaixo das comuns;
   - `JWT_SECRET` gerado pelo Render;
   - deploy automático só depois que o CI passa.
7. **Neon com conexão direta** (sem pooler), porque as migrations precisam dela, e o volume de uma demo não exige pooling.
8. **Nada é publicado por mim.** Você cria as contas e cadastra as chaves nos painéis dos serviços ([guia](../guides/deploy.md)).

## Consequências

- Mais uma forma de servir o frontend para manter. Ela é coberta por `web.test.ts` e foi validada rodando o E2E contra a imagem.
- A primeira visita depois de 15 minutos parada espera cerca de 1 minuto (Render gratuito) e, na subida, as migrations rodam de novo (sem efeito quando já estão aplicadas).
- A imagem tem cerca de 1 GB, porque inclui a CLI do Prisma. O plano gratuito aceita.

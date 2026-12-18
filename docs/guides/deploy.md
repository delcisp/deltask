# Publicar a demo online (Render + Neon + Gemini)

Passo a passo para colocar o Deltask no ar **sem custo**, num contêiner único no Render, com o banco no Neon e o assistente no Gemini. A análise das opções está em [`hospedagem.md`](../hospedagem.md) e as decisões no [ADR-017](../decisions/ADR-017-demo-online-conteiner-unico.md).

**Antes de começar, saiba o que muda numa demo pública:**

- O plano gratuito do Render **dorme após 15 minutos sem visitas**. A primeira visita depois disso espera cerca de 1 minuto.
- A cota gratuita do Gemini é **dividida entre todos os visitantes**. Por isso, cada conta tem 20 mensagens por dia no assistente.
- No plano gratuito, **o Google pode usar as mensagens** para melhorar os produtos dele. O cadastro e o login mostram esse aviso.
- Os jobs (avisos de vencimento e retenção) só rodam enquanto o serviço está acordado.

Você vai criar três contas gratuitas, nenhuma pede cartão. Guarde as chaves só nos painéis dos serviços: nunca no repositório, nem em mensagens.

## 1. Banco no Neon

1. Crie uma conta em [neon.com](https://neon.com) e um projeto novo:
   - **Postgres:** versão 17.
   - **Região:** AWS US East 1 (N. Virginia), a mesma do Render no `render.yaml` (`virginia`). Banco e serviço na mesma região evitam somar atraso em cada consulta.
2. No painel do projeto, clique em **Connect**.
3. **Desligue "Connection pooling"**. As migrations precisam da conexão direta: o host não pode ter `-pooler`.
4. Copie a connection string. Ela termina em `?sslmode=require`; mantenha assim.

As extensões `pg_trgm` e `unaccent` são criadas pelas próprias migrations.

## 2. Chave do Gemini

1. Em [aistudio.google.com](https://aistudio.google.com), crie uma chave em **Get API key**.
2. Confira as cotas do projeto em **Rate limit**. O `render.yaml` usa 10 por minuto e 400 por dia, um pouco abaixo do comum para o Flash-Lite. Se as suas forem menores, ajuste `AI_GEMINI_RPM` e `AI_GEMINI_RPD` no Render depois.

## 3. Serviço no Render

1. Crie uma conta em [render.com](https://render.com) entrando com o GitHub e autorize o acesso ao repositório `delcisp/deltask`.
2. Vá em **New → Blueprint** e escolha o repositório. O Render lê o [`render.yaml`](../../render.yaml) da raiz.
3. Ele vai pedir os dois valores marcados como secretos:
   - `DATABASE_URL`: a connection string do Neon (passo 1).
   - `GEMINI_API_KEY`: a chave do Gemini (passo 2).
4. Confirme. O primeiro build leva de 5 a 10 minutos.

O que o blueprint configura sozinho:

| Item              | Valor                                                                                       |
| ----------------- | ------------------------------------------------------------------------------------------- |
| Imagem            | [`deploy/Dockerfile`](../../deploy/Dockerfile): API + frontend, com o aviso de demo pública |
| `JWT_SECRET`      | Gerado pelo Render (aleatório, 256 bits)                                                    |
| Endereço público  | `https://<nome-do-serviço>.onrender.com`, lido de `RENDER_EXTERNAL_URL`                     |
| Migrations        | Aplicadas a cada subida, antes da API (`prisma migrate deploy`)                             |
| Health check      | `/api/v1/health`                                                                            |
| Deploy automático | A cada push no `main`, **depois que o CI passa**                                            |

## 4. Conferir

1. Abra o endereço `onrender.com` do serviço. O aviso de demonstração aparece no cadastro.
2. Crie uma conta e uma tarefa.
3. No Assistente, peça: "Crie uma tarefa para estudar Node.js amanhã".
4. Opcional: crie a conta demo apontando para o serviço:

   ```bash
   DEMO_PASSWORD='uma-senha-só-sua-1' npm run seed:demo -- --url=https://<nome-do-serviço>.onrender.com
   ```

   Use uma senha nova. A padrão (`deltask-demo1`) está no repositório e qualquer um entraria na conta.

## Manutenção

| Situação                       | O que fazer                                                                               |
| ------------------------------ | ----------------------------------------------------------------------------------------- |
| Trocar a chave do Gemini       | Render → serviço → **Environment** → `GEMINI_API_KEY` → salvar (reinicia sozinho)         |
| Cota do Gemini esgotando cedo  | Diminua `AI_USER_MESSAGES_PER_DAY` no Render                                              |
| Apagar todas as contas e dados | Neon → **SQL Editor** → `TRUNCATE "User" CASCADE;` (apaga tudo que pertence aos usuários) |
| Tirar a demo do ar             | Render → serviço → **Settings** → **Suspend** (ou **Delete**)                             |
| Ver erros                      | Render → serviço → **Logs** (JSON do pino, sem dados sensíveis)                           |

## Problemas comuns

| Sintoma                                           | Causa e solução                                                                               |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Deploy falha em `prisma migrate deploy`           | `DATABASE_URL` com `-pooler` ou sem `sslmode=require`. Use a conexão direta do Neon           |
| `JWT_SECRET precisa ter pelo menos 32 caracteres` | O blueprint não gerou o valor. Em **Environment**, gere um com `openssl rand -base64 48`      |
| Login funciona mas a sessão cai ao recarregar     | Acesso por um domínio diferente do `onrender.com`. Defina `WEB_ORIGIN` com o domínio usado    |
| Assistente sem resposta                           | Veja os logs. Chave inválida aparece como erro do provedor; cota esgotada, como aviso no chat |
| Primeira visita demora 1 minuto                   | É o plano gratuito acordando. Esperado                                                        |

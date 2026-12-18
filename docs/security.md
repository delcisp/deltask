# Deltask: Segurança

> Fase 1. Status: **proposta, aguardando aprovação**. Responsável: Security Engineer, com revisão do Architect e do Code Reviewer.
> Referências: OWASP ASVS 4 (nível 1), OWASP API Security Top 10 (2023) e OWASP Top 10 for LLM Applications (2025).

## 1. Ativos e fronteiras de confiança

| Ativo                                                 | Onde fica                               | Quem pode ver                                                                                                                 |
| ----------------------------------------------------- | --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Senhas                                                | Só o hash bcrypt em `User.passwordHash` | Ninguém (nem logs, nem respostas da API)                                                                                      |
| Tarefas, conversas, trace, notificações               | PostgreSQL                              | Só o dono (`userId` do token)                                                                                                 |
| Chaves `GEMINI_API_KEY`, `GROQ_API_KEY`, `JWT_SECRET` | `.env` do backend                       | Só o processo do backend                                                                                                      |
| Conteúdo enviado ao LLM                               | Provedor configurado                    | Ollama: não sai da máquina. Gemini gratuito: pode ser usado pelo Google para melhorar produtos. Groq: conforme os termos dele |

Fronteiras: navegador ↔ API (não confiável → validado), API ↔ LLM (a saída do modelo é **não confiável**, igual a uma entrada do usuário), API ↔ Postgres (confiável, com queries parametrizadas).

## 2. Autenticação e sessão (ADR-005)

- Cadastro: senha de 8 a 72 bytes com letra e número; bcrypt custo 12; e-mail normalizado.
- Access JWT HS256 (15 min) em memória no frontend, enviado no header `Authorization`. Verificação com `algorithms: ['HS256']`, `iss` e `aud` fixos. Segredo com pelo menos 32 bytes, validado no boot.
- Refresh token opaco em cookie `httpOnly; Secure; SameSite=Strict; Path=/api/v1/auth`, guardado como hash SHA-256, rotacionado a cada uso, com detecção de reuso por família (janela de 30 s para abas simultâneas, que gera um irmão na mesma família).
- Logout e troca de senha revogam os refresh tokens. Trocar e-mail ou excluir a conta exige a senha atual.
- **Risco aceito:** depois de trocar a senha, os access tokens já emitidos para outras sessões continuam válidos por até 15 minutos (o prazo do JWT). Os refresh tokens são revogados na hora, então essas sessões não se renovam. Fechar essa janela exigiria consultar o banco em toda requisição (`tokenVersion`), o que foi adiado para manter o access token sem estado.
- Excluir a conta também apaga o cookie de refresh na resposta.
- Mensagens de erro de login genéricas ("e-mail ou senha inválidos") para não revelar se o e-mail existe. O cadastro com e-mail existente retorna 409 (aceito: é necessário para a UX e o rate limit reduz a enumeração).

## 3. Autorização e isolamento entre usuários

- O `userId` **sempre** vem do token, nunca do corpo, da query ou do LLM.
- Todo repositório exige `userId` no método (`findById(userId, id)`), então esquecer o filtro é erro de compilação, não um bug silencioso.
- Recurso de outra pessoa retorna **404**, não 403, para não revelar que existe.
- Testes de isolamento **parametrizados** cobrem todos os endpoints e todas as 12 ferramentas: o usuário B tenta ler, alterar, excluir e confirmar `PendingAction` do usuário A.

## 4. API e aplicação web

| Ameaça              | Controle                                                                                                                                                                                                                           |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SQL Injection       | Prisma parametrizado; `$queryRaw` só com tagged templates; nenhum SQL vindo do LLM; lint proíbe `$queryRawUnsafe`                                                                                                                  |
| XSS                 | React escapa por padrão; Markdown do chat com `react-markdown` sem `rehype-raw`; CSP pelo helmet (`default-src 'self'`, sem `unsafe-inline` em scripts); fontes locais                                                             |
| CSRF                | O access token vai em header, então as rotas de dados não são vulneráveis. O cookie de refresh usa `SameSite=Strict` e a rota confere o `Origin`. Frontend e API servidos no mesmo site (proxy `/api`)                             |
| CORS                | Só a origem exata do frontend, com `credentials: true`                                                                                                                                                                             |
| Força bruta e abuso | `express-rate-limit`: global 300 req/15 min por IP; login 5 falhas/15 min por IP+e-mail e 30 falhas/15 min por IP (impede trocar de e-mail para contornar o limite); cadastro 10/h por IP; assistente 10 mensagens/min por usuário |
| Payloads grandes    | `express.json({ limit: '100kb' })`; mensagem do chat até 2.000 caracteres; descrição até 5.000                                                                                                                                     |
| Mass assignment     | Schemas Zod estritos (`.strict()`) por rota; o controller nunca repassa `req.body` direto ao Prisma                                                                                                                                |
| Erros               | Handler global no formato RFC 9457 com `requestId`; stack trace só em desenvolvimento                                                                                                                                              |
| Cabeçalhos          | helmet (HSTS em produção, `X-Content-Type-Options`, `Referrer-Policy`, `frame-ancestors 'none'`)                                                                                                                                   |
| Proxy reverso       | `app.set('trust proxy', 1)` atrás de proxy, senão o rate limit por IP vê sempre o mesmo IP                                                                                                                                         |
| Imagens no chat     | `react-markdown` com `disallowedElements: ['img']` e CSP `img-src 'self' data:`, para o modelo não vazar dados em URLs de imagem                                                                                                   |
| Dependências        | `npm audit --audit-level=high` no CI e Dependabot                                                                                                                                                                                  |

## 5. Segurança do agente de IA (OWASP LLM Top 10)

| Risco                                                                                                         | Controle                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **LLM01 Prompt injection** direta ("ignore suas regras") e indireta (texto malicioso no título de uma tarefa) | O modelo não tem poder próprio: só chama 12 ferramentas da allowlist, cada uma com escopo de `userId` imposto no servidor. Dados do usuário chegam ao modelo só como resultado de ferramenta, delimitados por `<dados_do_usuario>`. Exclusões e lotes exigem clique humano (ADR-007). No pior caso, uma injeção faz 1 gravação (criar ou alterar uma tarefa) do próprio usuário, e isso fica registrado no histórico |
| **LLM02 Vazamento de dados**                                                                                  | O contexto só tem dados do próprio usuário. Sem segredos no prompt. Aviso de privacidade para o plano gratuito do Gemini                                                                                                                                                                                                                                                                                             |
| **LLM05 Saída sem tratamento**                                                                                | Argumentos de ferramenta sempre passam por normalização + Zod, inclusive quando o provedor promete schema. A resposta é Markdown sem HTML. Links só `http(s)`                                                                                                                                                                                                                                                        |
| **LLM06 Agência excessiva**                                                                                   | Allowlist fixa, risco por ferramenta (READ/WRITE/DESTRUCTIVE/BULK), máximo de 1 gravação por turno sem confirmação, com as demais agrupadas em uma única PendingAction, 20 itens por lote, 5 iterações                                                                                                                                                                                                               |
| **LLM07 Vazamento do system prompt**                                                                          | O prompt não tem segredos; vazá-lo não dá poder nenhum                                                                                                                                                                                                                                                                                                                                                               |
| **LLM10 Consumo sem limites**                                                                                 | Cotas por usuário e por provedor, timeouts, circuit breaker, tamanho máximo de mensagem                                                                                                                                                                                                                                                                                                                              |
| Confusão entre memória e permissão                                                                            | Resumos e conversas antigas nunca alteram o `ToolContext`; cada ferramenta reverifica dono e estado no banco                                                                                                                                                                                                                                                                                                         |
| Confirmação forjada                                                                                           | Não existe ferramenta de confirmação. Só `POST /assistant/pending-actions/:id/confirm`, autenticado, do dono, dentro da validade, com checagem de `updatedAt`                                                                                                                                                                                                                                                        |
| SSRF via provedor                                                                                             | `OLLAMA_BASE_URL` vem só do `.env`. O usuário escolhe o provedor por **ID** (`ollama`, `gemini`, `groq`), nunca por URL                                                                                                                                                                                                                                                                                              |
| Ollama exposto na rede                                                                                        | O Ollama não tem autenticação. O README orienta a mantê-lo em `127.0.0.1` (não usar `OLLAMA_HOST=0.0.0.0`); no Docker em Linux, o backend acessa o host por `extra_hosts: host.docker.internal:host-gateway`                                                                                                                                                                                                         |
| Quebra de delimitador                                                                                         | O texto `<dados_do_usuario>` é removido do conteúdo do usuário antes de ir ao modelo                                                                                                                                                                                                                                                                                                                                 |
| Raciocínio do modelo                                                                                          | Desligado ou oculto por provedor; nunca persistido nem exibido (`ai-agents.md` §5)                                                                                                                                                                                                                                                                                                                                   |
| Trace falsificado                                                                                             | O trace é escrito pelo backend a partir de fatos, com templates; o texto do modelo nunca vira passo do trace                                                                                                                                                                                                                                                                                                         |

## 6. Segredos e logs

- `.env` no `.gitignore`; `.env.example` sem valores; validação com Zod no boot (o app não sobe com segredo fraco ou faltando).
- Pre-commit com `gitleaks` (ou `secretlint`) via lint-staged, e o mesmo scan no CI.
- O frontend nunca recebe chave nem URL de provedor de IA. O bundle do Vite só expõe variáveis `VITE_*`, e nenhuma delas contém segredo.
- `pino.redact` com caminhos explícitos: `req.headers.authorization`, `req.headers.cookie`, `res.headers["set-cookie"]`, `req.body.password`, `req.body.currentPassword`, `req.body.newPassword`, `*.accessToken`, `*.refreshToken`, `*.apiKey`. Os adaptadores de LLM nunca logam headers.
- Conteúdo do chat e argumentos de ferramentas não vão para o log de aplicação em nível `info`; ficam só no banco, com retenção.

## 7. Privacidade e retenção

- Excluir a conta apaga tudo em cascata.
- `AgentRun`/`AgentLog`, `LlmUsage` e `PendingAction` resolvidas: 90 dias. Notificações lidas: 30 dias. Tarefas com soft delete: 30 dias.
- O README e a tela de Configurações explicam para onde o conteúdo vai em cada provedor.

## 8. Checklist de testes de segurança (Fases 2 a 5)

- [x] Rota protegida sem token → 401; token expirado → 401; token com `alg: none` ou outro `aud` → 401. (`auth.test.ts`)
- [x] Reuso de refresh fora da janela revoga a família. (`auth.test.ts`)
- [x] Usuário B recebe 404 em todos os endpoints e ferramentas com IDs do usuário A. (`security.test.ts`, `tasks.test.ts`, `assistant.test.ts`)
- [x] Rate limit de login retorna 429 após 5 falhas. (`auth.test.ts`)
- [x] Campos extras no corpo são rejeitados (422). (`security.test.ts`)
- [x] Busca com `'; DROP TABLE` e `%` retorna resultados normais. (`security.test.ts`, `tasks.test.ts`)
- [x] Título `<img src=x onerror=alert(1)>` aparece como texto em todas as telas e no chat. (`security.test.ts`, E2E `xss.spec.ts`)
- [x] Injeção em título de tarefa não exclui nada e não faz mais de 1 gravação sem confirmação. (`assistant.test.ts`, `sanitize.test.ts`)
- [x] Resposta do modelo com `![](https://...)` não carrega imagem. (`Markdown.test.tsx`)
- [x] Confirmar `PendingAction` de outro usuário → 404; expirada → 410; tarefa alterada desde a prévia → 409; dois cliques → executa uma vez. (`assistant.test.ts`)
- [x] Nenhuma chave aparece no bundle do frontend (`grep` no build) nem nos logs. (`npm run check:bundle` no CI, `logger.test.ts`)
- [x] `npm audit` sem vulnerabilidades altas. (CI)

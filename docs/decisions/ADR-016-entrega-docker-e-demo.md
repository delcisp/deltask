# ADR-016: Entrega com Docker Compose completo, conta demo pela API e hospedagem adiada

- **Status:** Aceito
- **Data:** 18/12/2026
- **Relacionados:** ADR-005, ADR-009, ADR-015

## Contexto

O RNF-10 pede que `docker compose up` suba Postgres, backend e frontend. Até a Fase 5, o Compose tinha só o banco. A Fase 6 também pede uma demo roteirizada, imagens para o README e uma avaliação de hospedagem gratuita.

## Alternativas consideradas

- **Frontend no Compose:** a API servindo o build do React, ou um contêiner nginx separado.
- **Migrations:** rodar no início da API, ou num serviço próprio que termina antes de a API subir.
- **Dados de demo:** script SQL, seed com Prisma, ou script que usa a API REST.
- **Hospedagem:** publicar agora ou deixar como proposta.

## Decisões

1. **nginx serve o frontend e repassa `/api` para a API.** Frontend e API ficam na mesma origem (http://localhost:8080), então o cookie de refresh `SameSite=Strict` do ADR-005 funciona sem mudar código. A API não publica porta e usa `TRUST_PROXY=1`.
2. **Serviço `migrate` de execução única.** Usa o estágio de build da imagem da API, que tem a CLI do Prisma, roda `prisma migrate deploy` e termina. A API só sobe depois que ele termina com sucesso. A imagem final da API não precisa da CLI para migrar.
3. **Portas só em `127.0.0.1`.** Postgres (5432) e web (8080) não ficam expostos na rede local. O Postgres usa a senha fixa de desenvolvimento, então não deve ficar acessível de fora.
4. **Ollama do host por `host.docker.internal`; perfil `ollama` opcional.** No Docker Desktop, o Ollama instalado na máquina é alcançado direto. No Linux, o Ollama do host escuta só em `127.0.0.1`, e o perfil `ollama` sobe um contêiner na mesma rede, sem expor o Ollama.
5. **Conta demo criada pela API (`npm run seed:demo`).** Passa pelas mesmas validações, histórico e notificações do app. Funciona igual com `npm run dev` e com o Compose, e não duplica dados se rodar de novo. Por isso as tarefas concluídas aparecem todas no dia em que o seed roda: a API não permite datas de conclusão no passado.
6. **Imagens geradas por script (`scripts/capture-screenshots.mjs`).** As imagens do README podem ser refeitas quando a interface mudar. O assistente nas imagens usa o Ollama simulado dos testes E2E, e isso está dito na legenda.
7. **Job `docker` no CI.** Faz o build da stack, sobe os serviços e confere o frontend e a API pelo nginx. Assim, o `docker compose up` do README não quebra sem ninguém ver.
8. **Hospedagem pública fica como proposta** ([`hospedagem.md`](../hospedagem.md)). Publicar exigiria contas suas, uma chave do Gemini compartilhada entre visitantes e uma mudança para servir o frontend pela API. Isso depende da sua decisão.

## Consequências

- O README passa a abrir com três comandos e não exige Node.js para ver o app.
- A imagem da API tem cerca de 840 MB, porque os workspaces do npm instalam ferramentas de desenvolvimento junto. Para uso local isso é aceitável; reduzir a imagem fica como melhoria.
- O Ollama em contêiner roda só em CPU, a menos que a GPU seja configurada à parte.

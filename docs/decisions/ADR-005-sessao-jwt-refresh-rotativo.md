# ADR-005: Access JWT curto em memória + refresh token rotativo em cookie httpOnly

- Status: Proposto · Data: 2026-12-17

## Alternativas

1. JWT longo no localStorage: simples, mas vulnerável a XSS e sem revogação.
2. Sessão com cookie no servidor: segura, mas exige CSRF token em todas as rotas e foge do pedido de JWT.
3. Access JWT de 15 min (em memória, header `Authorization`) + refresh token opaco (cookie `httpOnly`, `Secure`, `SameSite=Strict`, path `/api/v1/auth`), guardado como hash SHA-256 e rotacionado a cada uso, com detecção de reuso por família.

## Decisão

Opção 3. JWT assinado com HS256 via `jose`, verificado com `algorithms: ['HS256']`, `iss` e `aud` fixos; segredo de pelo menos 32 bytes em env; claims mínimas (`sub`, `iat`, `exp`, `iss`, `aud`).

- Janela de tolerância de 30 s: se o refresh recém-rotacionado for reapresentado (duas abas ao mesmo tempo), o servidor emite um **novo token irmão na mesma família** (o banco só guarda hashes, então não dá para reenviar o sucessor), em vez de tratar como roubo. `rotatedAt` e `replacedById` em `RefreshToken` controlam a janela. Fora dessa janela, o reuso revoga a família inteira.
- Deploy obrigatoriamente **same-site**: o frontend e a API ficam na mesma origem (`/api` via proxy), senão o cookie `SameSite=Strict` não é enviado.

## Consequências

- XSS não consegue ler o refresh; logout e troca de senha revogam sessões.
- CSRF fica limitado ao endpoint de refresh, protegido por SameSite=Strict e checagem de Origin.
  − O frontend precisa da lógica de refresh com fila de requisições.

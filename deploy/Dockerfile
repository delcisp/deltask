# Imagem de contêiner único para a demo online (Render + Neon, ADR-017):
# a API serve também o build do frontend, na mesma origem.
# Contexto de build: raiz do repositório.

FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci --ignore-scripts
COPY tsconfig.base.json ./
COPY shared shared
COPY backend backend
COPY frontend frontend
# Build da demo pública: mostra o aviso no cadastro e no login.
ARG VITE_PUBLIC_DEMO=true
ENV VITE_PUBLIC_DEMO=$VITE_PUBLIC_DEMO
RUN npm run db:generate --workspace backend \
  && npm run build --workspace shared \
  && npm run build --workspace backend \
  && npm run build --workspace frontend

FROM node:22-bookworm-slim AS runtime
WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY backend/package.json backend/
COPY frontend/package.json frontend/
# Com as dependências de desenvolvimento do backend: a CLI do Prisma aplica as migrations na
# subida (o preDeployCommand do Render não existe no plano gratuito).
COPY backend/prisma backend/prisma
COPY backend/prisma.config.ts backend/
# `prisma generate` baixa o engine de migração no build, como root. Em runtime o usuário `node`
# não pode escrever em node_modules.
RUN npm ci --workspace shared --workspace backend --include-workspace-root=false --ignore-scripts \
  && npm run db:generate --workspace backend \
  && npm cache clean --force
COPY --from=build /app/shared/dist shared/dist
COPY --from=build /app/backend/dist backend/dist
COPY --from=build /app/frontend/dist web
ENV NODE_ENV=production \
    WEB_DIST_DIR=/app/web \
    TRUST_PROXY=1
USER node
WORKDIR /app/backend
EXPOSE 10000
CMD ["sh", "-c", "npx prisma migrate deploy && exec node dist/server.js"]

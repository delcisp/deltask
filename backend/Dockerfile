# Imagem da API. Contexto de build: raiz do repositório (npm workspaces).
# docker compose build api

FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY backend/package.json backend/
COPY frontend/package.json frontend/
# Só os workspaces da API. O cliente do Prisma é gerado no estágio de build.
RUN npm ci --workspace shared --workspace backend --include-workspace-root=false --ignore-scripts

# Estágio de build. Também é usado pelo serviço `migrate` (tem a CLI do Prisma).
FROM deps AS build
COPY tsconfig.base.json ./
COPY shared shared
COPY backend backend
RUN npm run db:generate --workspace backend \
  && npm run build --workspace shared \
  && npm run build --workspace backend

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci --workspace shared --workspace backend --include-workspace-root=false --omit=dev --ignore-scripts \
  && npm cache clean --force
COPY --from=build /app/shared/dist shared/dist
COPY --from=build /app/backend/dist backend/dist
USER node
WORKDIR /app/backend
EXPOSE 3333
CMD ["node", "dist/server.js"]

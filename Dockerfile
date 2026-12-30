# Imagem única: a API também entrega o site compilado, na mesma origem.
FROM node:22-slim AS frontend
WORKDIR /app
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ .
RUN npm run build

FROM node:22-slim
# O Prisma precisa do OpenSSL
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY backend/package*.json ./
RUN npm ci
COPY backend/ .
RUN npx prisma generate && npm run build
COPY --from=frontend /app/dist ./public
ENV NODE_ENV=production STATIC_DIR=public
USER node
EXPOSE 3333
# Aplica migrações e atualiza o catálogo antes de subir a API
CMD ["sh", "-c", "npm run db:deploy && exec node dist/server.js"]

FROM node:22-slim
# O Prisma precisa do OpenSSL
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npx prisma generate && npm run build && mkdir /data && chown node:node /data
ENV NODE_ENV=production DATABASE_URL=file:/data/app.db
USER node
EXPOSE 3333
# Aplica migrações e atualiza o catálogo antes de subir a API
CMD ["sh", "-c", "npm run db:deploy && exec node dist/server.js"]

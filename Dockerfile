# Herbalhub API server (Express + Prisma) - production image without dev tools
# Dokploy: Build Type = Dockerfile, Docker File = Dockerfile (Build Path = this folder),
# Docker Context Path = empty, Docker Build Stage = empty, Build-time Arguments = empty.
# All env vars (DATABASE_URL, secrets, ...) stay in Dokploy's normal Environment tab: read at runtime.

# 1) Install all deps (postinstall runs "prisma generate"), then drop dev-only packages
FROM node:22-alpine AS deps
RUN apk add --no-cache openssl
WORKDIR /app
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci --no-audit --no-fund && npm prune --omit=dev

# 2) Run (listens on PORT from Dokploy env, default 5000)
FROM node:22-alpine AS run
RUN apk add --no-cache openssl
WORKDIR /app
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY . .
EXPOSE 5000
CMD ["node", "src/index.js"]

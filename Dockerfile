# Node 24 LTS; Angular 22.3 requires Node >=24.15 within the 24.x line.
FROM node:24-bookworm-slim AS frontend-build
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci --include=dev
COPY frontend/ ./
RUN npm run build

FROM node:24-bookworm-slim AS backend-build
WORKDIR /app/backend
# Native dependency fallback for Argon2 on Linux.
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY backend/package*.json ./
RUN npm ci --include=dev
COPY backend/ ./
RUN npm run build && npm prune --omit=dev

FROM node:24-bookworm-slim AS runtime
ENV NODE_ENV=production
ENV PORT=3000
WORKDIR /app/backend
COPY --from=backend-build --chown=node:node /app/backend/package*.json ./
COPY --from=backend-build --chown=node:node /app/backend/node_modules ./node_modules
COPY --from=backend-build --chown=node:node /app/backend/dist ./dist
COPY --from=frontend-build --chown=node:node /app/frontend/dist/frontend/browser /app/frontend/dist/frontend/browser
USER node
EXPOSE 3000
CMD ["node", "dist/server.js"]

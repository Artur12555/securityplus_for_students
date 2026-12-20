FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY tsconfig*.json index.html vite.config.ts ./
COPY src/ src/
COPY public/ public/
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production CONTAINER=1 DATA_DIR=/data
COPY --from=build /app/dist/ dist/
COPY server/ server/
COPY content/ content/
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:8787/api/healthz || exit 1
CMD ["node", "server/server.mjs"]

FROM node:24-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202 AS build
WORKDIR /app
COPY package*.json ./
COPY server/package.json ./server/
COPY client/package.json ./client/
RUN npm ci --no-fund --no-audit
COPY client/ client/
RUN npm run build && npm prune --omit=dev --workspace=server --no-audit --no-fund

FROM node:24-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=5050 UPLOAD_DIR=/data/uploads
COPY --from=build /app/client/dist ./client/dist
COPY --from=build /app/node_modules ./node_modules
COPY server/package.json ./server/
COPY server/src/ ./server/src/
RUN mkdir -p /data/uploads && chown 1000:1000 /data/uploads
USER 1000:1000
EXPOSE 5050
CMD ["node", "server/src/server.js"]

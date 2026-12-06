FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM oven/bun:1-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000 DB_PATH=/data/votes.sqlite
COPY --from=build /app/dist ./dist
COPY server ./server
COPY src/data ./src/data
COPY src/share.ts src/data.ts ./src/
COPY --from=build /app/node_modules/jpeg-js ./node_modules/jpeg-js
# Coolify's healthcheck tries curl first and logs "curl: not found" before falling back to wget.
RUN apk add --no-cache curl && mkdir -p /data && chown bun:bun /data
USER bun
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1
CMD ["bun", "server/index.ts"]

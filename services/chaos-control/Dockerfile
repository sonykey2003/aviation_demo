FROM node:26-slim AS build
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci
COPY tsconfig.json tsconfig.build.json vitest.config.ts ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

FROM node:26-slim
WORKDIR /app
VOLUME ["/data"]
COPY --from=build /app/package.json /app/package-lock.json* ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
RUN mkdir -p /data && chown -R node:node /data /app
ENV OTEL_SERVICE_NAME=chaos-control \
    SERVICE_VERSION=1.0.0 \
    SERVICE_TEAM=sre \
    BUSINESS_UNIT=technology \
    PORT=8090 \
    DEPLOYMENT_ENVIRONMENT=non-prod \
    CHAOS_STATE_FILE=/data/chaos-state.json
USER node
EXPOSE 8090
CMD ["node", "--require", "./dist/telemetry.js", "dist/main.js"]

FROM node:26-slim AS build
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci
COPY tsconfig.json tsconfig.build.json jest.config.js ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

FROM node:26-slim
WORKDIR /app
COPY --from=build /app/package.json /app/package-lock.json* ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
ENV OTEL_SERVICE_NAME=loyalty-svc \
    SERVICE_VERSION=2.3.0 \
    SERVICE_TEAM=loyalty-platform \
    BUSINESS_UNIT=loyalty \
    PORT=8082 \
    DEPLOYMENT_ENVIRONMENT=non-prod
USER node
EXPOSE 8082
CMD ["node", "--require", "./dist/telemetry.js", "dist/main.js"]

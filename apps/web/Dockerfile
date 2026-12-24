FROM node:26-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.30.6-alpine
ENV GATEWAY_UPSTREAM=http://gateway:8000 \
    OTLP_UPSTREAM=http://otel-agent:4318 \
    API_BASE_URL=/api \
    OTLP_TRACES_URL=/otlp/v1/traces \
    SERVICE_VERSION=1.0.0 \
    DEPLOYMENT_ENVIRONMENT=non-prod \
    CHAOS_LAB_ENABLED=true \
    SPLUNK_RUM_APP_NAME=straits-air-web
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY nginx/40-straits-runtime.sh /docker-entrypoint.d/40-straits-runtime.sh
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080

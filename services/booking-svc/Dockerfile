FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /workspace
COPY pom.xml .
COPY src ./src
RUN mvn -B -ntp -DskipTests package

FROM eclipse-temurin:21-jre-noble
RUN apt-get update \
  && apt-get install -y --no-install-recommends curl \
  && rm -rf /var/lib/apt/lists/*

RUN groupadd --system --gid 10001 app && useradd --system --uid 10001 --gid 10001 app
WORKDIR /app

COPY --from=build /workspace/target/booking-svc.jar /app/booking-svc.jar
COPY --from=build /workspace/target/otel/opentelemetry-javaagent.jar /otel/opentelemetry-javaagent.jar
COPY entrypoint.sh /app/entrypoint.sh
RUN chmod +x /app/entrypoint.sh && chown -R app:app /app /otel

ENV OTEL_SERVICE_NAME=booking-svc \
    SERVICE_VERSION=1.4.2 \
    BASELINE_VERSION=1.4.2 \
    SERVICE_TEAM=commercial-booking \
    BUSINESS_UNIT=commercial \
    DEPLOYMENT_ENVIRONMENT=non-prod \
    PORT=8081 \
    OTEL_INSTRUMENTATION_LOGBACK_APPENDER_EXPERIMENTAL_LOG_ATTRIBUTES=true \
    OTEL_INSTRUMENTATION_COMMON_DB_STATEMENT_SANITIZER_ENABLED=true

EXPOSE 8081
USER 10001
ENTRYPOINT ["/app/entrypoint.sh"]


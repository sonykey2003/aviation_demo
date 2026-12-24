FROM litellm/litellm:v1.108.35-lts

COPY config.yaml /app/config.yaml
ENV OTEL_SERVICE_NAME=litellm OTEL_EXPORTER=otlp_http OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf SERVICE_VERSION=1.108.35-lts
EXPOSE 4000
CMD ["--config", "/app/config.yaml", "--port", "4000", "--num_workers", "1"]

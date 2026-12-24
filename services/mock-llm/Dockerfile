FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app

COPY py-common /opt/py-common
COPY mock-llm/requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir /opt/py-common -r /app/requirements.txt && useradd -u 10001 -m app

COPY mock-llm/app /app/app
COPY mock-llm/entrypoint.sh /app/entrypoint.sh
RUN chmod +x /app/entrypoint.sh

USER 10001
ENV OTEL_SERVICE_NAME=mock-llm SERVICE_VERSION=0.1.0 SERVICE_TEAM=ai-platform BUSINESS_UNIT=technology PORT=8087 \
    MOCK_LLM_LATENCY_MS_MIN=300 MOCK_LLM_LATENCY_MS_MAX=900 MOCK_LLM_MODEL_NAME=straits-mock-1 \
    OTEL_PYTHON_LOGGING_AUTO_INSTRUMENTATION_ENABLED=true OTEL_PYTHON_EXCLUDED_URLS=healthz
EXPOSE 8087
ENTRYPOINT ["/app/entrypoint.sh"]

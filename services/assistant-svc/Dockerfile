FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app

COPY py-common /opt/py-common
COPY assistant-svc/requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir /opt/py-common -r /app/requirements.txt && useradd -u 10001 -m app

COPY assistant-svc/app /app/app
COPY assistant-svc/entrypoint.sh /app/entrypoint.sh
RUN chmod +x /app/entrypoint.sh

USER 10001
ENV OTEL_SERVICE_NAME=assistant-svc SERVICE_VERSION=0.9.0 SERVICE_TEAM=ai-platform BUSINESS_UNIT=digital PORT=8084 \
    OTEL_PYTHON_LOGGING_AUTO_INSTRUMENTATION_ENABLED=true OTEL_PYTHON_EXCLUDED_URLS=healthz
EXPOSE 8084
ENTRYPOINT ["/app/entrypoint.sh"]

FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app

COPY py-common /opt/py-common
COPY notify-worker/requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir /opt/py-common -r /app/requirements.txt && useradd -u 10001 -m app

COPY notify-worker/worker /app/worker
COPY notify-worker/entrypoint.sh /app/entrypoint.sh
RUN chmod +x /app/entrypoint.sh

USER 10001
ENV OTEL_SERVICE_NAME=notify-worker SERVICE_VERSION=1.2.0 SERVICE_TEAM=airport-ops BUSINESS_UNIT=customer-services PORT=8086 \
    OTEL_PYTHON_LOGGING_AUTO_INSTRUMENTATION_ENABLED=true
EXPOSE 8086
ENTRYPOINT ["/app/entrypoint.sh"]

FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app

COPY py-common /opt/py-common
COPY checkin-svc/requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir /opt/py-common -r /app/requirements.txt && useradd -u 10001 -m app

COPY checkin-svc/app /app/app
COPY checkin-svc/entrypoint.sh /app/entrypoint.sh
RUN chmod +x /app/entrypoint.sh

USER 10001
ENV OTEL_SERVICE_NAME=checkin-svc SERVICE_VERSION=1.8.1 SERVICE_TEAM=airport-ops BUSINESS_UNIT=customer-services PORT=8083 \
    OTEL_PYTHON_LOGGING_AUTO_INSTRUMENTATION_ENABLED=true OTEL_PYTHON_EXCLUDED_URLS=healthz
EXPOSE 8083
ENTRYPOINT ["/app/entrypoint.sh"]

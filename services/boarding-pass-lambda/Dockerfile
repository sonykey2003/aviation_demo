FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app

COPY py-common /opt/py-common
COPY boarding-pass-lambda/requirements-runner.txt /app/requirements.txt
RUN pip install --no-cache-dir /opt/py-common -r /app/requirements.txt && useradd -u 10001 -m app

COPY boarding-pass-lambda/src /app/src
COPY boarding-pass-lambda/runner /app/runner
COPY boarding-pass-lambda/entrypoint.sh /app/entrypoint.sh
RUN chmod +x /app/entrypoint.sh

USER 10001
ENV PYTHONPATH=/app/src:/app OTEL_SERVICE_NAME=boarding-pass-lambda SERVICE_VERSION=1.0.3 SERVICE_TEAM=airport-ops BUSINESS_UNIT=customer-services PORT=8088 \
    OTEL_PYTHON_LOGGING_AUTO_INSTRUMENTATION_ENABLED=true
EXPOSE 8088
ENTRYPOINT ["/app/entrypoint.sh"]

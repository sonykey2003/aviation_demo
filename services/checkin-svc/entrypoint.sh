#!/bin/sh
set -eu

OTEL_RESOURCE_ATTRIBUTES="service.version=${SERVICE_VERSION},deployment.environment=${DEPLOYMENT_ENVIRONMENT:-non-prod},team=${SERVICE_TEAM},business.unit=${BUSINESS_UNIT},service.namespace=straits-air${OTEL_RESOURCE_ATTRIBUTES_EXTRA:+,${OTEL_RESOURCE_ATTRIBUTES_EXTRA}}"
export OTEL_RESOURCE_ATTRIBUTES

exec opentelemetry-instrument uvicorn app.main:app --host 0.0.0.0 --port "${PORT}" --workers 1 --no-access-log

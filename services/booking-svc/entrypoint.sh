#!/bin/sh
set -eu

if [ -n "${CHAOS_CONTROL_URL:-}" ]; then
  override="$(curl -fsS --max-time 2 "${CHAOS_CONTROL_URL}/api/chaos/flags/booking-svc/version-override" || true)"
  if [ -n "${override}" ] && printf '%s' "${override}" | grep -Eq '^[0-9A-Za-z.\-]+$'; then
    export SERVICE_VERSION="${override}"
    export CHAOS_BAD_DEPLOY_ACTIVE=true
  else
    export SERVICE_VERSION="${BASELINE_VERSION:-1.4.2}"
    export CHAOS_BAD_DEPLOY_ACTIVE=false
  fi
fi

extra=""
if [ -n "${OTEL_RESOURCE_ATTRIBUTES_EXTRA:-}" ]; then
  extra=",${OTEL_RESOURCE_ATTRIBUTES_EXTRA}"
fi
export OTEL_RESOURCE_ATTRIBUTES="service.version=${SERVICE_VERSION},deployment.environment=${DEPLOYMENT_ENVIRONMENT:-non-prod},team=${SERVICE_TEAM:-commercial-booking},business.unit=${BUSINESS_UNIT:-commercial},service.namespace=straits-air${extra}"

exec java -XX:MaxRAMPercentage=70 -javaagent:/otel/opentelemetry-javaagent.jar -jar /app/booking-svc.jar


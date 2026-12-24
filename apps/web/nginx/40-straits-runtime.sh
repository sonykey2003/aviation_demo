#!/bin/sh
set -eu

validate_value() {
  case "$1" in
    *\"*|*\\*)
      echo "invalid runtime config value: contains forbidden quote or backslash" >&2
      exit 1
      ;;
  esac
}

for value in \
  "${API_BASE_URL:-/api}" \
  "${OTLP_TRACES_URL:-/otlp/v1/traces}" \
  "${DEPLOYMENT_ENVIRONMENT:-non-prod}" \
  "${SERVICE_VERSION:-1.0.0}" \
  "${SPLUNK_RUM_REALM:-}" \
  "${SPLUNK_RUM_TOKEN:-}" \
  "${SPLUNK_RUM_APP_NAME:-straits-air-web}" \
  "${CHAOS_LAB_ENABLED:-true}"
do
  validate_value "$value"
done

mkdir -p /tmp/straits-runtime

rum_enabled=false
if [ -n "${SPLUNK_RUM_REALM:-}" ] && [ -n "${SPLUNK_RUM_TOKEN:-}" ]; then
  rum_enabled=true
fi

chaos_lab_enabled=false
case "$(echo "${CHAOS_LAB_ENABLED:-true}" | tr '[:upper:]' '[:lower:]')" in
  true|1|yes)
    chaos_lab_enabled=true
    ;;
  *)
    chaos_lab_enabled=false
    ;;
esac

cat > /tmp/straits-runtime/config.js <<EOF
window.__STRAITS_CONFIG__ = {
  apiBaseUrl: "${API_BASE_URL:-/api}",
  otlpTracesUrl: "${OTLP_TRACES_URL:-/otlp/v1/traces}",
  deploymentEnvironment: "${DEPLOYMENT_ENVIRONMENT:-non-prod}",
  serviceVersion: "${SERVICE_VERSION:-1.0.0}",
  rum: {
    enabled: ${rum_enabled},
    realm: "${SPLUNK_RUM_REALM:-}",
    rumAccessToken: "${SPLUNK_RUM_TOKEN:-}",
    applicationName: "${SPLUNK_RUM_APP_NAME:-straits-air-web}"
  },
  chaosLabEnabled: ${chaos_lab_enabled}
};
EOF

cat > /tmp/straits-runtime/healthz.json <<EOF
{
  "service": "web",
  "version": "${SERVICE_VERSION:-1.0.0}",
  "status": "ok",
  "environment": "${DEPLOYMENT_ENVIRONMENT:-non-prod}",
  "activeFaults": [],
  "time": "$(date -u +"%Y-%m-%dT%H:%M:%S.000Z")"
}
EOF

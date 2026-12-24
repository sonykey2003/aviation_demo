#!/bin/bash
set -euo pipefail

if [ -z "${AWS_REGION:-}" ] || [ -z "${K3S_PRIVATE_IP:-}" ]; then
  echo "AWS_REGION and K3S_PRIVATE_IP are required"
  exit 1
fi

mkdir -p /opt/straits/bin /etc/otelcol-contrib /etc/straits

if [ -n "${ARTIFACTS_BUCKET:-}" ] && aws s3 ls "s3://${ARTIFACTS_BUCKET}/otel/otelcol-contrib_0.167.0_linux_arm64.rpm" --region "${AWS_REGION}" >/dev/null 2>&1; then
  aws s3 cp "s3://${ARTIFACTS_BUCKET}/otel/otelcol-contrib_0.167.0_linux_arm64.rpm" /opt/straits/bin/otelcol-contrib_0.167.0_linux_arm64.rpm --region "${AWS_REGION}"
else
  curl -fsSL -o /opt/straits/bin/otelcol-contrib_0.167.0_linux_arm64.rpm \
    https://github.com/open-telemetry/opentelemetry-collector-releases/releases/download/v0.167.0/otelcol-contrib_0.167.0_linux_arm64.rpm
fi

rpm -Uvh /opt/straits/bin/otelcol-contrib_0.167.0_linux_arm64.rpm || true
if [ -f /opt/straits/otel/agent-vm.yaml ]; then
  cp /opt/straits/otel/agent-vm.yaml /etc/otelcol-contrib/config.yaml
elif [ -f /etc/otelcol-contrib/config.yaml ]; then
  :
else
  echo "missing /opt/straits/otel/agent-vm.yaml; run VM user-data provisioning first"
  exit 1
fi

cat >/etc/straits/otelcol.env <<EOF
K3S_OTLP_ENDPOINT=http://${K3S_PRIVATE_IP}:30318
EOF

if [ ! -f /etc/systemd/system/otelcol-contrib.service ]; then
  echo "missing /etc/systemd/system/otelcol-contrib.service; run VM user-data provisioning first"
  exit 1
fi
systemctl daemon-reload
systemctl enable otelcol-contrib
systemctl restart otelcol-contrib

#!/bin/bash
set -euo pipefail

if [ -z "${ARTIFACTS_BUCKET:-}" ] || [ -z "${AWS_REGION:-}" ] || [ -z "${K3S_PRIVATE_IP:-}" ]; then
  echo "ARTIFACTS_BUCKET, AWS_REGION and K3S_PRIVATE_IP are required"
  exit 1
fi

mkdir -p /opt/straits /etc/straits /opt/straits/bin
id -u legacyfares >/dev/null 2>&1 || useradd -m -s /bin/bash legacyfares

aws s3 cp "s3://${ARTIFACTS_BUCKET}/legacy-fares/legacy-fares-linux-arm64.tar.gz" /opt/straits/bin/legacy-fares-linux-arm64.tar.gz --region "${AWS_REGION}"
mkdir -p /opt/straits/legacy-fares
tar -xzf /opt/straits/bin/legacy-fares-linux-arm64.tar.gz -C /opt/straits/legacy-fares

FARES_DB_PASSWORD="$(aws ssm get-parameter --name /straits-air/fares-db-password --with-decryption --region "${AWS_REGION}" --query Parameter.Value --output text)"
INTERNAL_ADMIN_TOKEN="$(aws ssm get-parameter --name /straits-air/internal-admin-token --with-decryption --region "${AWS_REGION}" --query Parameter.Value --output text)"

cat >/etc/straits/legacy-fares.env <<EOF
PORT=8085
MYSQL_HOST=${K3S_PRIVATE_IP}
MYSQL_PORT=30306
MYSQL_DATABASE=fares
MYSQL_USER=fares
MYSQL_PASSWORD=${FARES_DB_PASSWORD}
CHAOS_CONTROL_URL=http://${K3S_PRIVATE_IP}:30090
OTEL_EXPORTER_OTLP_ENDPOINT=http://127.0.0.1:4318
OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf
DEPLOYMENT_ENVIRONMENT=non-prod
OTEL_RESOURCE_ATTRIBUTES_EXTRA=host.type=vm
INTERNAL_ADMIN_TOKEN=${INTERNAL_ADMIN_TOKEN}
EOF

if [ ! -f /etc/systemd/system/legacy-fares.service ]; then
  echo "missing /etc/systemd/system/legacy-fares.service; run VM user-data provisioning first"
  exit 1
fi
chown -R legacyfares:legacyfares /opt/straits/legacy-fares /etc/straits/legacy-fares.env
chmod 600 /etc/straits/legacy-fares.env

systemctl daemon-reload
systemctl enable legacy-fares
systemctl restart legacy-fares

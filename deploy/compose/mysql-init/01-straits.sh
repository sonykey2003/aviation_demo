#!/bin/sh
set -eu

if [ -z "${MYSQL_ROOT_PASSWORD:-}" ]; then
  echo "MYSQL_ROOT_PASSWORD is required"
  exit 1
fi

if [ -z "${LOYALTY_DB_PASSWORD:-}" ] || [ -z "${FARES_DB_PASSWORD:-}" ]; then
  echo "LOYALTY_DB_PASSWORD and FARES_DB_PASSWORD are required"
  exit 1
fi

mysql -uroot -p"${MYSQL_ROOT_PASSWORD}" <<SQL
CREATE DATABASE IF NOT EXISTS straits_loyalty;
CREATE DATABASE IF NOT EXISTS fares;
CREATE USER IF NOT EXISTS 'loyalty'@'%' IDENTIFIED BY '${LOYALTY_DB_PASSWORD}';
GRANT ALL PRIVILEGES ON straits_loyalty.* TO 'loyalty'@'%';
CREATE USER IF NOT EXISTS 'fares'@'%' IDENTIFIED BY '${FARES_DB_PASSWORD}';
GRANT ALL PRIVILEGES ON fares.* TO 'fares'@'%';
FLUSH PRIVILEGES;
SQL

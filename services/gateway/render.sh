#!/bin/sh
set -eu

if [ "$#" -lt 1 ]; then
  echo "usage: $0 <output-kong-yaml> [output-lua-config]" >&2
  exit 1
fi

OUT_YAML="$1"
OUT_LUA="${2:-/opt/straits/lua/straits/config.lua}"
TEMPLATE_PATH="${KONG_TEMPLATE_PATH:-/opt/straits/kong.yml.tmpl}"
if [ ! -f "$TEMPLATE_PATH" ]; then
  SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
  if [ -f "$SCRIPT_DIR/kong.yml.tmpl" ]; then
    TEMPLATE_PATH="$SCRIPT_DIR/kong.yml.tmpl"
  fi
fi

REQUIRED_SUBSTS="UPSTREAM_BOOKING_URL UPSTREAM_FARES_URL UPSTREAM_LOYALTY_URL UPSTREAM_CHECKIN_URL UPSTREAM_ASSISTANT_URL UPSTREAM_CHAOS_URL OTEL_TRACES_ENDPOINT SERVICE_VERSION DEPLOYMENT_ENVIRONMENT"
REQUIRED_COMMON="$REQUIRED_SUBSTS CHAOS_CONTROL_URL"

for var in $REQUIRED_COMMON; do
  eval "val=\${$var:-}"
  if [ -z "$val" ]; then
    echo "render.sh: required env var '$var' is empty" >&2
    exit 1
  fi
  case "$val" in
    *"|"*)
      echo "render.sh: env var '$var' contains unsupported '|' character" >&2
      exit 1
      ;;
  esac
done

mkdir -p "$(dirname "$OUT_YAML")" "$(dirname "$OUT_LUA")"
cp "$TEMPLATE_PATH" "$OUT_YAML"

escape_sed() {
  printf "%s" "$1" | sed -e 's/[&|]/\\&/g'
}

for var in $REQUIRED_SUBSTS; do
  eval "raw=\${$var}"
  esc="$(escape_sed "$raw")"
  placeholder="\${${var}}"
  sed -i.bak "s|$placeholder|$esc|g" "$OUT_YAML"
  rm -f "${OUT_YAML}.bak"
done

if grep -q '\${[A-Z0-9_][A-Z0-9_]*}' "$OUT_YAML"; then
  echo "render.sh: unresolved template placeholders in $OUT_YAML" >&2
  exit 1
fi

cat >"$OUT_LUA" <<EOF
return {
  chaos_control_url = "${CHAOS_CONTROL_URL}",
  service_version = "${SERVICE_VERSION}",
  deployment_environment = "${DEPLOYMENT_ENVIRONMENT}"
}
EOF

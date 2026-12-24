#!/bin/sh
set -eu

/opt/straits/render.sh /opt/straits/kong.yml /opt/straits/lua/straits/config.lua
exec /docker-entrypoint.sh kong docker-start

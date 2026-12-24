FROM kong:3.9.5

USER root
RUN mkdir -p /opt/straits/lua/straits
COPY kong.yml.tmpl /opt/straits/kong.yml.tmpl
COPY lua/straits/*.lua /opt/straits/lua/straits/
COPY docker-entrypoint-straits.sh /opt/straits/docker-entrypoint-straits.sh
COPY render.sh /opt/straits/render.sh
RUN chmod +x /opt/straits/docker-entrypoint-straits.sh /opt/straits/render.sh && \
    chown -R kong:0 /opt/straits

USER kong

ENV KONG_DATABASE=off \
    KONG_DECLARATIVE_CONFIG=/opt/straits/kong.yml \
    KONG_PROXY_LISTEN=0.0.0.0:8000 \
    KONG_STATUS_LISTEN=0.0.0.0:8100 \
    KONG_ADMIN_LISTEN=off \
    KONG_TRACING_INSTRUMENTATIONS=all \
    KONG_TRACING_SAMPLING_RATE=1.0 \
    KONG_UNTRUSTED_LUA=on \
    KONG_LUA_PACKAGE_PATH=/opt/straits/lua/?.lua;; \
    KONG_PROXY_ACCESS_LOG=/dev/stdout \
    KONG_PROXY_ERROR_LOG=/dev/stderr \
    KONG_HEADERS=off \
    UPSTREAM_BOOKING_URL=http://booking-svc:8081 \
    UPSTREAM_FARES_URL=http://legacy-fares:8085 \
    UPSTREAM_LOYALTY_URL=http://loyalty-svc:8082 \
    UPSTREAM_CHECKIN_URL=http://checkin-svc:8083 \
    UPSTREAM_ASSISTANT_URL=http://assistant-svc:8084 \
    UPSTREAM_CHAOS_URL=http://chaos-control:8090 \
    CHAOS_CONTROL_URL=http://chaos-control:8090 \
    OTEL_TRACES_ENDPOINT=http://otel-agent:4318/v1/traces \
    SERVICE_VERSION=3.9.5-straits.1 \
    DEPLOYMENT_ENVIRONMENT=non-prod \
    OTEL_SERVICE_NAME=gateway \
    SERVICE_TEAM=platform-integration \
    BUSINESS_UNIT=technology

ENTRYPOINT ["/opt/straits/docker-entrypoint-straits.sh"]

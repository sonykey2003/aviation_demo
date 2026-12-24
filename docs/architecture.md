# Straits Air architecture

Straits Air is a synthetic airline demo that mirrors a mixed enterprise estate: web + mobile frontends, polyglot services, eventing, serverless, relational and NoSQL stores, and AI gatewaying.

## Local topology (compose)

```
web (:8080) -> gateway (:8000) -> booking-svc (:8081) -> mssql
                             -> loyalty-svc (:8082) -> mysql
                             -> checkin-svc (:8083) -> redpanda
                             -> assistant-svc (:8084) -> litellm (:4000) -> mock-llm (:8087) or Bedrock
                             -> legacy-fares (:8085) -> mysql/fares
checkin-svc -> checkin.completed topic -> notify-worker (:8086) -> SNS -> SQS -> boarding-pass-runner (:8088)
checkin-svc + lambda/runner -> DynamoDB (boarding passes + kiosk sessions)
chaos-control (:8090) distributes flags and monkey config to all services
```

## AWS runtime

- **k3s on EC2 m6i.xlarge** for containers
- **EC2 t4g.small VM** for `legacy-fares` systemd process
- managed **SNS, SQS, Lambda, DynamoDB, ECR, CloudWatch Logs**
- one API ingress to `web`, which proxies `/api` to gateway and `/otlp` to collector

## Service identity and ownership

| Service | Runtime | Port | Namespace | Team | Business unit |
|---|---:|---:|---|---|---|
| web | nginx + React | 8080 | web | digital-web | digital |
| gateway | Kong 3.9.5 | 8000 | web | platform-integration | technology |
| booking-svc | Java 21 / Spring Boot | 8081 | core | commercial-booking | commercial |
| loyalty-svc | Node 26 / NestJS | 8082 | core | loyalty-platform | loyalty |
| checkin-svc | Python / FastAPI | 8083 | core | airport-ops | customer-services |
| assistant-svc | Python / FastAPI | 8084 | ai | ai-platform | digital |
| legacy-fares | .NET 10 | 8085 | core (VM on AWS) | revenue-management | commercial |
| notify-worker | Python | 8086 | core | airport-ops | customer-services |
| mock-llm | Python / FastAPI | 8087 | ai | ai-platform | technology |
| boarding-pass-lambda | Python 3.12 | n/a | Lambda | airport-ops | customer-services |
| chaos-control | Node / Fastify | 8090 | core | sre | technology |

## Core flows

1. **Search / book**: client -> gateway -> booking-svc -> legacy-fares (+ loyalty accrual side call)
2. **Redeem**: client -> loyalty-svc -> booking-svc -> loyalty transaction
3. **Check-in pipeline**: client -> checkin-svc -> Kafka -> notify-worker -> SNS/SQS -> lambda/runner -> DynamoDB
4. **Assistant**: client -> assistant-svc -> LiteLLM -> provider + tool calls to booking/loyalty
5. **Chaos**: web Chaos Lab -> chaos-control -> per-service flags poll + monkey controls


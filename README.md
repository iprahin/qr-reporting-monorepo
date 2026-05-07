# QR Reporting Monorepo

Production-like NestJS monorepo for public QR vehicle reports, asynchronous notification delivery, retry/DLQ processing, idempotency, and observability.

## Services

- `qr-public-api` — public HTTP API for QR reports and admin retry endpoint.
- `notification-worker` — RabbitMQ consumer that sends Telegram notifications.
- `postgres` — primary database.
- `rabbitmq` — message broker.
- `migrator` — one-off Prisma migration container.
- `otel-collector` — OpenTelemetry collector.
- `jaeger` — local trace UI.

## Architecture

```txt
Client
  |
  | POST /public/reports/:vehicleId
  | Idempotency-Key: ...
  v
qr-public-api
  |
  | transaction:
  | - public_report_requests
  | - reports
  | - outbox_events
  v
PostgreSQL
  |
  | OutboxPublisherService
  v
RabbitMQ
  |
  | report.notifications queue
  v
notification-worker
  |
  | - claim report with updateMany
  | - create notification_delivery
  | - send Telegram
  | - write processed_event
  | - write notification_logs
  v
Telegram
```

Main production guarantees
Request idempotency

Idempotency-Key is required for public report creation.

Same key + same payload:

returns the same response
does not create another report
does not create another outbox event

Same key + different payload:

409 Conflict

Worker race protection

The worker claims a report using atomic conditional update:

await prisma.report.updateMany({
where: {
id: reportId,
statusCode: REPORT_STATUS.PENDING,
},
data: {
statusCode: REPORT_STATUS.PROCESSING,
},
});

Only one worker can change Pending to Processing.

Event idempotency

Processed events are stored in processed_events.

same eventId cannot be processed twice

Notification delivery tracking

Telegram delivery state is stored in notification_deliveries.

Notification audit trail is stored in notification_logs.

Recovery

The worker recovery process handles stuck states:

Sent delivery + Processing report -> Sent report
old Sending delivery -> Unknown + Needs review
Processing report without delivery -> Pending

Requirements

Node.js 22+
pnpm
Docker
Docker Compose
Environment

Create .env.docker:

NODE_ENV=production

DATABASE_URL=postgresql://app:app@postgres:5432/rental_crm?schema=public
RABBITMQ_URL=amqp://app:app@rabbitmq:5672

PORT=3000
WORKER_HEALTH_PORT=3001

ADMIN_TOKEN=secret
IDEMPOTENCY_SECRET=change-this-long-random-secret

TELEGRAM_BOT_TOKEN=PASTE_YOUR_BOT_TOKEN_HERE
TELEGRAM_DEFAULT_CHAT_ID=PASTE_DEV_CHAT_ID_HERE

OTEL_ENABLED=true
OTEL_EXPORTER_OTLP_ENDPOINT=http://otel-collector:4318
Start locally with Docker
docker compose up --build

Check containers:

docker compose ps
Run database seed
docker compose run --rm migrator sh -c "pnpm db:seed"
Healthchecks

API:

curl http://localhost:3000/health/live
curl http://localhost:3000/health/ready

Worker:

curl http://localhost:3001/health/live
curl http://localhost:3001/health/ready

RabbitMQ UI:

http://localhost:15672

Credentials:

app / app

Jaeger UI:

http://localhost:16686

Create public report
curl -X POST "http://localhost:3000/public/reports/PASTE_VEHICLE_ID_HERE" \
 -H "Content-Type: application/json" \
 -H "Idempotency-Key: report-form-test-key-00000001" \
 -d "{\"issueTypeCode\":1,\"message\":\"Vehicle blocks the exit\"}"

Manual admin retry
curl -X POST "http://localhost:3000/admin/reports/PASTE_REPORT_ID_HERE/retry" \
 -H "X-Admin-Token: secret"

Tests

Start test infrastructure:

pnpm test:infra:up

Generate Prisma client:

pnpm test:db:generate

Apply migrations:

pnpm test:db:migrate

Run tests:

pnpm test:e2e

Run all:

pnpm test:all

Stop test infrastructure:

pnpm test:infra:down

Useful SQL

Latest reports:

select
id,
status_code,
is_processed,
error_text,
created_at,
updated_at
from reports
order by created_at desc
limit 10;

Notification deliveries:

select
event_id,
report_id,
channel_code,
recipient,
status_code,
attempt_count,
external_message_id,
last_error,
sent_at
from notification_deliveries
order by created_at desc
limit 10;

Notification logs:

select
event_id,
report_id,
channel_code,
status_code,
message,
metadata,
created_at
from notification_logs
order by created_at desc
limit 20;
Troubleshooting
Prisma P1000

If database credentials do not match:

docker compose down -v
docker compose up --build
RabbitMQ PRECONDITION_FAILED

If queue arguments changed, remove RabbitMQ volume:

docker compose down
docker volume ls
docker volume rm qr-reporting_rental_rabbitmq_data
docker compose up --build
Idempotency conflict

Same Idempotency-Key cannot be reused with a different request body.

Use a new key for a new logical report.

Project structure

apps/
qr-public-api/
notification-worker/

libs/
contracts/
database/
notification-logs/
observability/

prisma/
schema.prisma
migrations/
seed.ts

test/
helpers/
_.e2e-spec.ts
_.integration-spec.ts

---

# `.gitignore`

node_modules
dist
coverage

.env
.env.\*
!.env.example

.DS_Store
.idea
.vscode

generated/prisma

# .env.example

    NODE_ENV=development

DATABASE_URL=postgresql://app:app@localhost:5433/rental_crm?schema=public
RABBITMQ_URL=amqp://app:app@localhost:5672

PORT=3000
WORKER_HEALTH_PORT=3001

ADMIN_TOKEN=secret
IDEMPOTENCY_SECRET=change-this-long-random-secret

TELEGRAM_BOT_TOKEN=PASTE_YOUR_BOT_TOKEN_HERE
TELEGRAM_DEFAULT_CHAT_ID=PASTE_DEV_CHAT_ID_HERE

OTEL_ENABLED=false
OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318

## Swagger / OpenAPI

Swagger UI is available when `SWAGGER_ENABLED=true`.

```txt
http://localhost:3000/docs
```

OpenAPI JSON:

http://localhost:3000/docs/json

Public report endpoint requires:

Idempotency-Key: unique-client-generated-key

Admin endpoints require:

X-Admin-Token: secret

In real production, keep Swagger disabled or protect it behind authentication.

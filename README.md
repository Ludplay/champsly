# Champsly

A tournament management platform: create tournaments, seed groups, auto-generate a round-robin match schedule, and track results and standings through to completion. The domain model isn't tied to any single game — `Tournament` → `Phase` → `Group`/`Match` → `Player` is generic enough to run a tournament for cards, sports, esports, or anything else played in brackets or groups.

This is also a learning project: the [architecture evolution plan](docs/implementation-plans/architecture-evolution.md) is a deliberate, staged roadmap from a working MVP toward a production-grade, cloud-deployed system (DDD-lite, CQRS, event-driven architecture with Kafka, observability, AWS via LocalStack and then real AWS, Kubernetes) — each phase chosen to demonstrate a specific principle, not just to add features.

## Preview

The app isn't deployed anywhere yet, so here's what it looks like running locally.

![Active tournament dashboard](docs/screenshots/1.png)
*Dashboard view of an ongoing tournament — groups, assigned players, wins, and scores.*

![Phase and match management](docs/screenshots/2.png)
*Phase management — creating phases and entering match scores round by round.*

## Monorepo layout

```
backend/        Node.js/Express + TypeScript REST API (see backend/CLAUDE.md)
frontend/       React + TypeScript + Vite web app (see frontend/CLAUDE.md)
lambdas/        Standalone AWS Lambda functions (Phase 8.6 / 10.7 — not yet implemented)
terraform/      Infrastructure as code for LocalStack and real AWS (Phase 8.7 / 10.2 — not yet implemented)
observability/  Prometheus, Grafana, Loki and Alloy configuration
docs/           Architecture plan and other project documentation
```

Everything lives in one repository deliberately — see the "Monorepo structure decision" in the [architecture plan](docs/implementation-plans/architecture-evolution.md#2-target-architecture-end-state) for the reasoning.

## Tech stack

**Backend** — Node.js, Express, TypeScript, Sequelize (PostgreSQL), Awilix (dependency injection), Zod (validation), Pino (structured logging), OpenTelemetry (tracing), prom-client (metrics), Sentry (error tracking).

**Testing** — Jest 30 with `@swc/jest`, Testcontainers (PostgreSQL) + Supertest for integration tests, Ajv (JSON Schema) for Kafka event contracts, V8 coverage with an HTML report.

**Frontend** — React 19, TypeScript, Vite, Tailwind CSS, shadcn/ui, axios.

**Local infrastructure** — Docker Compose, PostgreSQL, Kafka (3-node KRaft cluster, `kafkajs` client) + kafka-ui, and an observability stack: Jaeger, Prometheus + kafka-exporter, Loki + Grafana Alloy, Grafana.

## System Design

![Champsly target-state AWS system design](docs/system-design/champsly-system-design.svg)

The target-state AWS deployment (Phase 10/11 of the [architecture evolution plan](docs/implementation-plans/architecture-evolution.md)): the frontend (S3 + CloudFront) leads into API Gateway, which routes to an Auto Scaling Group of Backend API instances (Phase 11.3), a Lambda for the stateless schedule-preview route (10.7), and a Message Queue, before reaching RDS PostgreSQL. The database panel shows the CQRS read/write connection split built in Phase 4.6 — both connections point at the same instance until Phase 11.8 temporarily provisions a real read replica to test the swap.

## Getting started

The project runs via Docker Compose — this is the primary and supported way to run it locally.

**Prerequisites:** Docker and Docker Compose.

```bash
git clone <this-repo>
cd champsly

cp backend/.env.example backend/.env
# edit backend/.env if needed — the defaults match docker-compose.yml

docker compose up -d
docker compose exec champsly-backend npm run migrate
```

| Service | URL | Notes |
|---|---|---|
| Frontend | http://localhost:5173 | React app |
| Backend API | http://localhost:4001/api/v1 | REST API |
| PostgreSQL | localhost:5432 | db `champsly`, user `user` |
| Kafka | localhost:19092 / 29092 / 39092 | 3-node KRaft cluster |
| kafka-ui | http://localhost:8080 | optional: `docker compose --profile tools up -d kafka-ui` |
| Health | http://localhost:4001/health, http://localhost:4001/health/ready | liveness / readiness (readiness checks the database) |
| Metrics | http://localhost:4001/metrics | Prometheus scrape endpoint |
| Grafana | http://localhost:3000 | tournament dashboard; anonymous view, `admin`/`admin` to edit |
| Jaeger | http://localhost:16686 | traces |
| Prometheus | http://localhost:9090 | metrics |
| Grafana Alloy | http://localhost:12345 | log pipeline UI (logs are stored in Loki, queried from Grafana) |

Error tracking is optional: set `SENTRY_DSN` in `backend/.env` to a sentry.io project's DSN to send errors there; Sentry stays off when it is empty.

Source changes on the host are picked up live in both containers — no rebuild needed for day-to-day development. See `backend/CLAUDE.md` for details on the Docker dev workflow (in particular, why `npm install` for a new backend dependency has to run *inside* the container, not on the host).

## Running tests

Backend tests run on the host, not inside the container: the integration tests start their own PostgreSQL container through the Docker socket. They need Node.js and Docker on the host, and nothing from the Compose stack — the dev database is never touched.

```bash
cd backend
npm install

npm test                    # all suites
npm run test:unit           # entities, value objects, handlers (in-memory fakes) — no Docker, a few seconds
npm run test:integration    # HTTP → real PostgreSQL via Testcontainers + Supertest
npm run test:contract       # Kafka event payloads against their JSON Schemas
npm run test:coverage       # all suites + HTML report in backend/coverage/index.html
npm run typecheck           # type-checks src/ and tests/
```

| Suite | Location | What it proves |
|---|---|---|
| Unit | `backend/tests/unit/` | Domain invariants (`Score`, `Email`, `Match.recordResult`…), standings math, and command handlers run against in-memory repositories — including which events reach the outbox |
| Integration | `backend/tests/integration/` | Real requests through the Express app into a migrated PostgreSQL: auth flow (register, verify, login, refresh rotation and theft detection, logout), tournament ownership, match generation and result recording with their outbox rows |
| Contract | `backend/tests/contract/` | Every Kafka event matches its schema in `backend/src/shared/events/schemas/` and survives a producer → consumer round trip; a renamed or added field fails the build |

Integration-test settings (PostgreSQL image, test JWT secret, log level) live in `backend/.env.test`. `test:coverage` enforces a minimum coverage threshold, so a drop below the current baseline fails the run.

## API

Routes are versioned under `/api/v1` (with one `/api/v2` route as a worked example of evolving a response shape without breaking existing clients — see plan step 1.8). A Postman collection is available at [`backend/docs/collection_postman.json`](backend/docs/collection_postman.json).

## Architecture

```
Request → Controller → CommandBus / QueryBus → Command / Query Handler → Repository → Sequelize Model → PostgreSQL
```

A layered clean architecture with CQRS, wired together with constructor injection (Awilix): controllers are thin HTTP handlers that dispatch a command or query through the `CommandBus` / `QueryBus`, command handlers hold the write-side business logic (committing domain events to the outbox in the same transaction), query handlers return DTOs from a separate read connection, and repositories are the only layer that talks to Sequelize — accessed by handlers through TypeScript interfaces (`src/shared/repositories/*.types.ts`), not concrete classes, so the data layer can be swapped or faked in tests without touching business logic.

See `backend/CLAUDE.md` for the full layer/naming conventions and `frontend/CLAUDE.md` for the frontend's feature-slice structure.

### Architecture snapshot

![Champsly architecture diagram — Phase 6 complete](docs/architecture-diagrams/v6.png)

A snapshot as of Phase 6 completion: solid boxes are implemented and wired, including the new telemetry layer added in Phase 6 (olive). Inside the backend, an OpenTelemetry `NodeSDK` traces HTTP, Express, `pg` and `kafkajs` calls; Sentry reports unexpected errors and 5xx responses; `prom-client` exposes `GET /metrics`; Pino log lines carry the active `trace_id`; and `GET /health` / `GET /health/ready` report liveness and readiness (readiness fails only when the database is unreachable, never because of Kafka). Below it sits the observability stack the backend feeds: Jaeger, Prometheus with kafka-exporter for consumer lag, Alloy shipping container logs to Loki, Grafana on top of all three, and Sentry as an external SaaS. Trace context also survives the event-driven path: the outbox stores each event's `traceparent` and the relay sends it as a Kafka header, so a request, its relay publish and the consumers it triggers show up as one trace. The dashed `kafka-ui` box is an optional tool started with the `tools` compose profile. See the [architecture evolution plan](docs/implementation-plans/architecture-evolution.md) for where each remaining piece lands as later phases land, or the [Phase 5](docs/architecture-diagrams/v5.png) / [Phase 4](docs/architecture-diagrams/v4.png) / [Phase 3](docs/architecture-diagrams/v3.png) / [Phase 2](docs/architecture-diagrams/v2.png) / [Phase 1](docs/architecture-diagrams/v1.png) diagrams for earlier snapshots.

### Kafka topics

![Kafka topics in kafka-ui](docs/kafka-ui/topics.png)
*The running cluster as seen in kafka-ui: one topic per domain event (`tournament.created`, `match.result-recorded`, `match.deleted`, `phase.completed`, `user.registered`), each with its own `.dlq`, plus the stream processor's compacted changelog and `group.standings` output. Every topic has 3 partitions and replication factor 3 with no out-of-sync replicas; `__transaction_state` is where Kafka tracks transactions, which lets the standings processor write each result all-or-nothing, so no update is lost or applied twice.*

### Observability

![Champsly backend and its observability tools](docs/observability/observability-scenario.png)
*How the backend feeds each observability tool: it pushes spans to Jaeger and errors to Sentry, while Prometheus scrapes its metrics (and Kafka consumer lag through kafka-exporter) and Alloy collects its logs into Loki. Grafana queries traces, logs and metrics from one place. A more detailed [C4 container view](docs/observability/observability-c4.png) lists the ports and protocols.*

## Project status

Phases 1 through 7 of the [architecture evolution plan](docs/implementation-plans/architecture-evolution.md) are complete:

- **Phase 1 — Foundation Hardening:** environment config, global error handling, request validation, structured logging, API versioning, rate limiting, Docker Compose, a full TypeScript migration, and repository interfaces enforcing dependency inversion.
- **Phase 2 — Entities & Value Objects (DDD-lite):** type-safe value objects (`TournamentStatus`, `MatchStatus`, `Score`, `PhaseType`), entity behavior moved onto the models (`Tournament.canStart/canFinish`, `Match.recordResult`, `Group.canAddPlayer`), standings computation extracted out of the repository into a pure service, `CreateTournamentInteractor` decoupled from other interactors, and an in-memory domain event bus (`TournamentCreated`, `MatchResultRecorded`, `PhaseCompleted`).
- **Phase 3 — Authentication & Login:** bcrypt password hashing, short-lived JWT access tokens with rotating opaque refresh tokens (reuse of a rotated-away token triggers theft detection, killing the whole session chain), email verification with a resend flow, `authenticate.middleware.ts` and `TournamentOwnershipService` scoping every tournament/group/phase/match to its owner, per-route rate limiting plus Helmet/CSP, and the matching frontend: `AuthContext`, a shared `api-client` with a 401→refresh→retry interceptor, register/login/verify-email screens, and protected routes.
- **Phase 4 — CQRS:** write interactors renamed to command handlers (16) and read interactors to query handlers (12), each dispatched through a `CommandBus`/`QueryBus` instead of controllers resolving them by name, query handlers returning DTOs (`src/application/dtos/`) instead of raw Sequelize rows, and a second `readModels` Sequelize connection with its own `*ReadRepository` set and read-bound `TournamentOwnershipService` — pointed at the same database today, repointable to a real read replica later via env vars alone.
- **Phase 5 — Event-Driven Architecture with Kafka:** a 3-node KRaft Kafka cluster (plus `kafka-ui`), a `KafkaEventBus` on `kafkajs` with an event registry, `schemaVersion`ed events, retries and per-topic dead-letter queues, consumers for verification email and automatic phase completion, group standings rebuilt as an event-sourced projection by a stream processor with a changelog-backed state store and exactly-once Kafka transactions, and a transactional outbox (`TransactionManager`, `outbox` table, `OutboxRelay`, `processed_events` deduplication) so publishing is atomic with the Postgres write.
- **Phase 6 — Observability:** OpenTelemetry tracing exported to Jaeger, with trace context carried through the outbox (`traceparent` column → Kafka header) so a request and the consumers it triggers form one trace; Sentry error tracking tagged with the same trace ID; Prometheus metrics (`/metrics`, HTTP latency, published events, tournaments by status) plus kafka-exporter for consumer lag; container logs shipped by Grafana Alloy to Loki; a provisioned Grafana with a tournament dashboard and trace links from logs; and `/health` / `/health/ready` endpoints for orchestrator probes.
- **Phase 7 — Testing Strategy:** 240 backend tests in three Jest projects — unit tests for entities, value objects and command handlers (against in-memory repository fakes, checking the events written to the outbox), integration tests through the HTTP API into a real PostgreSQL started by Testcontainers, and contract tests validating every Kafka event against a JSON Schema in both directions — plus an HTML coverage report with an enforced threshold. The Express app was split out into `createApp()` so tests can drive it without Kafka or a listening socket.

Phase 8 onward — AWS via LocalStack, Kubernetes, real AWS deployment — is planned but not yet started; see the plan for the full roadmap and the reasoning behind each step.

## License

[MIT](LICENSE)

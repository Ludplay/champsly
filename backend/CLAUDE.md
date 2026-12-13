# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
# Start (production-like)
npm start

# Start with auto-reload
npm run dev

# Run database migrations
npm run migrate
# or directly:
npx sequelize db:migrate

# Tests (run on the host, not in the container — integration tests start their own Postgres via Testcontainers)
npm test                  # unit + integration + contract
npm run test:unit         # no Docker needed
npm run test:integration
npm run test:contract
npm run test:coverage     # HTML report in coverage/index.html, enforces coverageThreshold
npm run typecheck         # tsc -p tests (src + tests, no emit)
```

The app runs on port **4001**.

## Tests

Jest 30 + `@swc/jest` (`jest.config.js`, three `projects`). TypeScript 7 has no JS compiler API, so `ts-jest` and a `jest.config.ts` don't work. Tests live in `tests/{unit,integration,contract}/`, mirroring `src/`, named `*.test.ts`.

- **Unit:** entities are Sequelize models built with `Model.build()` on a never-connected instance (`tests/support/offline-models.ts`). Handlers run against in-memory repositories in `tests/fakes/`, wired by `tests/support/in-memory-world.ts`; the outbox fake only returns events whose fake transaction committed.
- **Integration:** `globalSetup` loads `.env.test`, starts one Postgres container, exports `DB_*`/`DB_READ_*` and runs the migrations. Tests drive `createApp()` (`src/infra/http/create-app.ts`) with Supertest. Each test registers its own users, so files share the database without truncation. With `NODE_ENV=test` the rate limiters, the outbox relay and the stream processor are off, so Kafka-driven state (standings, verification emails) isn't covered.
- **Contract:** every topic in `event-registry.ts` needs a JSON Schema in `src/shared/events/schemas/<topic>.schema.json` (`additionalProperties: false`) and a sample in `tests/contract/support/event-samples.ts`; the suite fails otherwise. Changing an event's fields means updating its schema in the same change.

## Docker Dev Environment

The backend normally runs inside Docker Compose (`docker-compose.yml` at the monorepo root), not as a bare host process. The `champsly-backend` service bind-mounts `./backend:/app` (so source edits are picked up live by `nodemon` via `npm run dev`), **but `node_modules` is a separate named volume** (`backend_node_modules:/app/node_modules`), not part of that bind mount.

This means running `npm install <pkg>` on the host only updates the host's `node_modules` — it has **no effect** on the running container, which keeps using its own volume's stale `node_modules`. After adding/updating any dependency:

```bash
docker compose exec champsly-backend npm install
```

Skipping this step causes the container to crash-loop on `MODULE_NOT_FOUND` for the new package the moment `nodemon` restarts it (which happens immediately, since the bind-mounted source file requiring that package has already changed). A plain `docker compose build`/`up` does **not** fix this either — Docker does not re-seed an already-existing named volume from a rebuilt image.

Port 4001 on the host is this container, not a locally-run `node app.js` — testing against `localhost:4001` exercises the real Docker container.

### Kafka cluster

Three KRaft nodes (combined broker+controller, no Zookeeper) on `apache/kafka:3.9.1`. All three must be running for the stack to work well; they form a quorum, so start them together (`docker compose up -d`).

| Service | Internal (containers) | Host |
|---|---|---|
| `champsly-kafka-1` | `champsly-kafka-1:9092` | `localhost:19092` |
| `champsly-kafka-2` | `champsly-kafka-2:9092` | `localhost:29092` |
| `champsly-kafka-3` | `champsly-kafka-3:9092` | `localhost:39092` |

Topics default to RF 3 with `min.insync.replicas=2`; topic auto-creation is disabled. `CLUSTER_ID` is fixed in `docker-compose.yml`. If you change it, delete the `kafka_1_data`/`kafka_2_data`/`kafka_3_data` volumes too.

**kafka-ui** (topics, partitions, leaders, consumer lag, payloads) sits behind the `tools` profile and waits for all three brokers to be healthy:

```bash
docker compose --profile tools up -d kafka-ui   # http://localhost:8080
```

**CLI rules.** Kafka's scripts are not on `PATH`, so call them by full path (`/opt/kafka/bin/...`). Always override `KAFKA_HEAP_OPTS`: otherwise the CLI JVM inherits the broker's 384 MB heap and the 1 GB container is OOM-killed.

```bash
docker compose exec -e KAFKA_HEAP_OPTS=-Xmx128m champsly-kafka-2 /opt/kafka/bin/kafka-topics.sh --bootstrap-server localhost:9092 --list
```

**Memory.** The full stack needs WSL2 to have 10 GB: set `[wsl2]` `memory=10GB` in `C:\Users\<user>\.wslconfig`, then run `wsl --shutdown`. The three brokers take about 1.1 GB together at idle, with a 1 GB limit each; kafka-ui is capped at 512 MB.

### Production stack

`docker-compose.prod.yml` (repo root, project `champsly-prod`) is the EC2 stack: a migration container, the backend's `production` image stage, one Kafka broker (RF 1) and kafka-exporter; Postgres is RDS. Its env comes from `backend/.env.prod` (git-ignored; template `backend/.env.prod.example`). The dev service builds the Dockerfile's `build` stage. To test the prod stack locally (throwaway Postgres, API on `localhost:4002`):

```bash
docker compose -f docker-compose.prod.yml -f docker-compose.prod.local.yml up -d --build
docker compose -p champsly-prod down -v
```

## Architecture

This is a Node.js/Express REST API for managing tournaments (Champsly). It follows a clean architecture with three layers connected via **Awilix** dependency injection:

```
Request → Controller → Interactor (business logic) → Repository → Sequelize Model → PostgreSQL
```

**Layer conventions:**
- `src/controllers/**/*.ctrl.js` — thin HTTP handlers; resolve interactors from `req.container`
- `src/interactors/**/*.bs.js` — all business logic; receive dependencies via constructor (`params`)
- `src/infra/adapters/repositories/**/*.rep.ts` — data access; wrap Sequelize models
- `src/infra/db/models/` — Sequelize model definitions with associations
- `src/infra/db/migrations/` — Sequelize CLI migrations

**DI wiring:** `src/infra/config/register.js` registers every class with Awilix as `.scoped()` (one instance per request). Controllers access the container via `req.container.resolve('interactorName')`. When adding a new feature, register both the repository and all interactors in that file.

**Routes:** Routes are defined under `src/infra/http/routes/v1/index.ts` and `src/infra/http/routes/v2/index.ts`. CORS allows only the `CORS_ORIGIN` env value (`http://127.0.0.1:5173`, the frontend dev server, in dev).

## Domain Model

- **Tournament** — has many Phases, belongs to many Players (via `tournaments_players` join table)
- **Phase** — belongs to Tournament; a phase can be a "groups phase" or later elimination rounds
- **Group** — belongs to a Phase, has many Players (via `groups_players` join table)
- **Match** — belongs to Phase and optionally a Group; has `player1_id`, `player2_id`, `winner_player_id`, scores, `round_number`, and `status`
- **Player** — can participate in many Tournaments and Groups

The key business logic is `GenerateGroupsPhaseMatchesInteractor` (`src/interactors/phases/generate-groups-phase-matches.bs.js`), which implements a **round-robin scheduling algorithm** for all groups in a tournament's groups phase.

## Database Configuration

The app uses the config at `src/infra/config/config-sequelize.js` (PostgreSQL, host `champsly-db`, db `champsly`). This is also what Sequelize CLI uses (see `.sequelizerc`). The root `config/config.json` is unused/stale.

For local dev outside Docker, update the host in `config-sequelize.js` to `localhost` or `127.0.0.1`.

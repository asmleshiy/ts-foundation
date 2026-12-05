# Example apps

Two NestJS apps built on the library's source, as a service would use it:

| App    | What it does                                                                      |
|--------|-----------------------------------------------------------------------------------|
| `auth` | Creates, lists and revokes API keys, and verifies a key for other apps; a key CLI |
| `api`  | A service whose routes take an API key, verified by `auth`                        |

What every app shares (config, logging, the library's stores, docs, health, telemetry) is set up once in
`libs/project`; the feature packages are in `libs/packages`.

## Running locally

1. Start PostgreSQL (databases `auth` and `api`, user and password `examples`), Redis and the telemetry viewer:

   ```sh
   docker compose -f examples/compose.yaml up -d
   ```

2. Give each app a `.env` in its folder. Its `envars.md` lists the variables, with an example. `api` reaches `auth`
   at `AUTH_CLIENT_URL`, so run `auth` on another port (`PROJECT_PORT=3001`).
3. Apply `auth`'s migrations: `pnpm --filter @examples/auth db:migrate`.
4. Start the apps, each rebuilt on change:

   ```sh
   pnpm --filter @examples/auth dev
   pnpm --filter @examples/api dev
   ```

5. Create a key with `auth`'s CLI, on the last build:

   ```sh
   pnpm --filter @examples/auth cli key:create --name local --role owner
   ```

Outside production, an app serves its API reference at `/docs`.

## Telemetry

Every app sends traces, metrics and logs over OTLP to `OTEL_EXPORTER_OTLP_ENDPOINT`, `http://localhost:4318` unless
set: the library's decorators through `@ts-foundation/otel`, and the HTTP server, Fastify's routes, `pg`, `ioredis`
and `pino` through OpenTelemetry's instrumentations, so one request is one trace. `OTEL_SDK_DISABLED=true` turns it
off, as for an app run without the viewer.

The instrumentations load before the app, from `dist/instrumentation.js`: the `dev`, `start` and `cli` scripts run
`node --import ./dist/instrumentation.js`. Without it, the library's spans and metrics are still sent, the drivers'
are not.

The viewer (`grafana/otel-lgtm`) is Grafana at http://localhost:3030:

- **Traces:** Explore → Tempo; search by service (`PROJECT_NAME`), then open a trace.
- **Metrics:** Explore → Prometheus. Prometheus renames them: dots become underscores, counters end in `_total`,
  durations in `_seconds`, so `ts_foundation.cache.requests` is `ts_foundation_cache_requests_total`. The library's
  metrics are listed in [`packages/otel/README.md`](../packages/otel/README.md).
- **Logs:** Explore → Loki; a record carries the `trace_id` and `span_id` of the span it was written in.
- **Dashboards:** Dashboards → `ts-foundation`, the dashboards of `@ts-foundation/otel` on the library's metrics,
  provisioned from [`packages/otel/dashboards`](../packages/otel/dashboards) with its alert rules (Alerting → Alert
  rules → `ts-foundation`).

## Tests

```sh
pnpm test:examples
```

The specs start PostgreSQL and Redis in containers (Docker), and run with `OTEL_SDK_DISABLED=true`.

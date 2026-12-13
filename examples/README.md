# Example apps

Two NestJS apps built on the library's source, as a service would use it:

| App    | What it does                                                                      |
|--------|-----------------------------------------------------------------------------------|
| `auth` | Users and their API keys; verifies a key for other apps; a user and key CLI       |
| `api`  | A service whose routes take an API key or a session, verified by `auth`           |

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

5. Create the first owner, then a key it owns, with `auth`'s CLI, on the last build; the password comes from the
   standard input, out of the shell's history:

   ```sh
   echo 'a-long-local-password' | pnpm --filter @examples/auth cli user:create \
     --email owner@example.com --name Owner --role owner --password-stdin
   pnpm --filter @examples/auth cli key:create --name local --role owner --owner owner@example.com
   ```

Log in as that user for a session, then call a guarded route with its access token; `auth` accepts either an
`x-api-key` or a bearer token on every guarded route:

```sh
curl -s -X POST http://localhost:3001/auth/login -H 'content-type: application/json' \
  -d '{"email":"owner@example.com","password":"a-long-local-password"}'
curl -s http://localhost:3001/auth/me -H 'authorization: Bearer st_…'
```

An access token lasts 15 minutes; `POST /auth/refresh` with `{"refresh_token":"rt_…"}` rotates both tokens, and
`POST /auth/logout` ends the session.

Outside production, an app serves its API reference at `/docs`.

## Logging

App code logs with Nest's own `Logger`, named after its class; nothing is injected:

```ts
import { Logger } from '@nestjs/common'
import type { DebugMsg } from '@packages/debug'

class Audit {

  private readonly logger = new Logger(Audit.name)

  signedIn (user_id: string, ip: string): void {
    this.logger.log('A user logged in', { ip, user_id })                       // (message, fields)
    this.logger.warn({ message: 'A user logged in', args: { ip } } satisfies DebugMsg) // (record)
    this.logger.error(new Error('Lost'), { user_id })                          // (error, fields?)
  }

}
```

Every form becomes one record, the shape of the library's `TryCatch` reports: `sender` (the class), `message`, `args`
(the fields, keys as written), `stack` for an error, and the trace ids; pino writes it, as JSON outside the local
environment. Write no `method`: only a `TryCatch` report fills it, and `sender` with a message unique in the class
finds the call. `new Logger(this)` does not compile; `Logger` takes the class's name.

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

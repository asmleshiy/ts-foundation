# @ts-foundation/otel

OpenTelemetry for the `@ts-foundation/core` decorators: `Method.Trace` calls become spans, and the other decorators'
events become span events and metrics.

```sh
pnpm add @ts-foundation/otel @opentelemetry/api
```

## How it fits together

```
decorators  →  Telemetry hook  →  otelTelemetry()  →  @opentelemetry/api  →  OpenTelemetry SDK  →  backend
```

- `core` has no OpenTelemetry dependency. Its decorators talk to a telemetry hook a scope holds; without one, nothing
  is recorded.
- `otelTelemetry()` is that hook on `@opentelemetry/api`.
- `@opentelemetry/api` alone records nothing: every span and metric is a no-op until the application starts an
  OpenTelemetry SDK, which batches the data and sends it through an exporter to a backend that stores and shows it.

## Setup

Set the hook once at startup, for every scope or for one:

```ts
import { TsFoundation } from '@ts-foundation/core/lifecycle'
import { otelTelemetry } from '@ts-foundation/otel'

TsFoundation.setTelemetry({ telemetry: otelTelemetry() })
```

`otelTelemetry({ meter, propagator, tracer })` takes the tracer, meter and propagator to use; any left out comes from
the global OpenTelemetry API, which the SDK registers.

Open spans where a call deserves one:

```ts
import { Method } from '@ts-foundation/core/decorators'

class SomeService {

  @Method.Trace({ attributes: (id: string) => ({ 'some.id': id }) })
  @Method.Retry({ count: 3 })
  async load (id: string): Promise<Some> { … }

}
```

## What it records

### Spans

- `Method.Trace` opens one span per call, named `Class.method` (the function's name for `Fn.Trace`), with
  `code.function.name`, `ts_foundation.scope` and the attributes its `attributes` option picks from the arguments.
- A call that throws records the exception and sets the span's status to error, with `error.type`; a canceled call
  adds a `canceled` event and leaves the status unset.
- The other decorators open no span: they add events to the active span, whichever opened it (`Trace`, the
  application or an auto-instrumentation).
- `Broadcast` puts the active trace context in the message; `BroadcastListener` handles it in a consumer span named
  `process <channel>`, continuing the publisher's trace.
- With a span active, `TryCatch` adds `trace_id` and `span_id` to its log record, so a logged error leads to its
  trace.

### Metrics

Every metric carries `ts_foundation.scope`, `ts_foundation.decorator` and `code.function.name`, and the
`ts_foundation.broadcast.*` ones `messaging.destination.name`, the channel. Durations are in seconds.

| Metric                                    | Kind      | Recorded by             | Extra attributes                 |
|-------------------------------------------|-----------|-------------------------|----------------------------------|
| `ts_foundation.retry.attempts`            | counter   | `Retry`                 | `error.type`                     |
| `ts_foundation.cache.requests`            | counter   | `Instance`, `HashTable` | `ts_foundation.cache.result`     |
| `ts_foundation.throttle.wait.duration`    | histogram | `Throttle`              | —                                |
| `ts_foundation.concurrency.wait.duration` | histogram | `Concurrency`           | —                                |
| `ts_foundation.lock.wait.duration`        | histogram | `Single`                | —                                |
| `ts_foundation.lock.skipped`              | counter   | `Single`                | —                                |
| `ts_foundation.filter.skipped`            | counter   | `Filter`                | —                                |
| `ts_foundation.bulk.batch.size`           | histogram | `Bulk`                  | `error.type` on a failed send    |
| `ts_foundation.bulk.send.duration`        | histogram | `Bulk`                  | `error.type` on a failed send    |
| `ts_foundation.timeouts`                  | counter   | `Timeout`               | —                                |
| `ts_foundation.broadcast.published`       | counter   | `Broadcast`             | —                                |
| `ts_foundation.broadcast.received`        | counter   | `BroadcastListener`     | —                                |
| `ts_foundation.broadcast.handled`         | counter   | `BroadcastListener`     | `ts_foundation.broadcast.result` |
| `ts_foundation.interval.runs`             | counter   | `Interval`              | `ts_foundation.interval.result`  |
| `ts_foundation.cron.runs`                 | counter   | `Cron`                  | `ts_foundation.cron.result`      |
| `ts_foundation.issues.reported`           | counter   | `TryCatch` and others   | see below                        |

`ts_foundation.cache.result` is `hit`, `miss` or `shared`; `ts_foundation.interval.result` and
`ts_foundation.cron.result` are `ok`, `error` or `skipped`; `ts_foundation.broadcast.result` is `ok` or `error`.

`ts_foundation.issues.reported` counts each issue reported, once, logged or not: by `TryCatch` with `logging`, a
failed `Interval` or `Cron` run, a `BroadcastListener` rejection, or a failing bus. It carries `error.type`, the
issue's class, `ts_foundation.issue.code` and `ts_foundation.log.level`, the level it is reported at.

## Seeing the data

The application starts the OpenTelemetry SDK before the rest of its code loads, with exporters that send traces and
metrics over OTLP. The SDK's packages and options are OpenTelemetry's own; check them against the version you
install:

```ts
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http'
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http'
import { PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics'
import { NodeSDK } from '@opentelemetry/sdk-node'

new NodeSDK({
  serviceName: 'some-service',
  traceExporter: new OTLPTraceExporter(),
  metricReaders: [new PeriodicExportingMetricReader({ exporter: new OTLPMetricExporter() })],
}).start()
```

The exporters send to `http://localhost:4318` unless `OTEL_EXPORTER_OTLP_ENDPOINT` says otherwise. In production
that is usually an OpenTelemetry Collector or a hosted service; the application code stays the same.

To look at the data locally, run a backend that takes OTLP:

- Traces and metrics together: `docker run -p 3000:3000 -p 4317:4317 -p 4318:4318 grafana/otel-lgtm`, then Grafana
  at http://localhost:3000. Traces are under Explore → Tempo (search by service, then open a `Class.method` span to
  see its events); metrics under Explore → Prometheus.
- Traces only: `docker run -p 16686:16686 -p 4318:4318 jaegertracing/all-in-one`, then Jaeger at
  http://localhost:16686.

Prometheus renames metrics on the way in: dots become underscores, counters end in `_total` and durations in
`_seconds`, so `ts_foundation.retry.attempts` is queried as `ts_foundation_retry_attempts_total` and
`ts_foundation.throttle.wait.duration` as `ts_foundation_throttle_wait_duration_seconds_bucket`.

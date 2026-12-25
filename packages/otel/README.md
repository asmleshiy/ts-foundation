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
- An `Interval` or `Cron` run is a span of its own, `interval <Class.method>` or `cron <Class.method>`, and so is a
  `Bulk` send, `bulk <Class.method>`: each starts a new trace, a timer firing it rather than a call. A `Bulk` send's
  span holds its `bulk.sent` event and the spans the method opens, not the long-ended span of the call that queued
  the batch's first entry.
- The other decorators open no span: they add events to the active span, whichever opened it (`Trace`, the
  application or an auto-instrumentation). An event recorded once that span has ended is dropped; its measurement
  is still taken.
- `Broadcast` puts the active trace context in the message; `BroadcastListener` handles it in a consumer span named
  `process <channel>`, continuing the publisher's trace.
- With a span active, `TryCatch` adds `trace_id` and `span_id` to its log record, so a logged error leads to its
  trace.

### Metrics

Every metric carries `ts_foundation.scope`, `ts_foundation.decorator` and `code.function.name`, and the
`ts_foundation.broadcast.*` ones `messaging.destination.name`, the channel. Durations are in seconds.

The histograms advise their bucket boundaries: `0.005`, `0.01`, `0.025`, `0.05`, `0.075`, `0.1`, `0.25`, `0.5`,
`0.75`, `1`, `2.5`, `5`, `7.5`, `10`, `30` and `60` seconds for the durations, and `1`, `2`, `5`, `10`, `25`, `50`,
`100`, `250`, `500` and `1000` entries for `ts_foundation.bulk.batch.size`, instead of the SDK's defaults sized for
milliseconds. A view of the application's own replaces them.

| Metric                                    | Kind      | Recorded by             | Extra attributes                 |
|-------------------------------------------|-----------|-------------------------|----------------------------------|
| `ts_foundation.retry.attempts`            | counter   | `Retry`                 | `error.type`                     |
| `ts_foundation.cache.requests`            | counter   | `Instance`, `HashTable` | `ts_foundation.cache.result`     |
| `ts_foundation.throttle.wait.duration`    | histogram | `Throttle`              | —                                |
| `ts_foundation.concurrency.wait.duration` | histogram | `Concurrency`           | —                                |
| `ts_foundation.lock.wait.duration`        | histogram | `Single`                | —                                |
| `ts_foundation.lock.skipped`              | counter   | `Single`                | —                                |
| `ts_foundation.dedupe.skipped`            | counter   | `Dedupe`                | —                                |
| `ts_foundation.filter.skipped`            | counter   | `Filter`                | —                                |
| `ts_foundation.bulk.batch.size`           | histogram | `Bulk`                  | `error.type` on a failed send    |
| `ts_foundation.bulk.send.duration`        | histogram | `Bulk`                  | `error.type` on a failed send    |
| `ts_foundation.split.resends`             | counter   | `Split`                 | see below                        |
| `ts_foundation.split.rejected`            | counter   | `Split`                 | see below                        |
| `ts_foundation.timeouts`                  | counter   | `Timeout`               | —                                |
| `ts_foundation.broadcast.published`       | counter   | `Broadcast`             | —                                |
| `ts_foundation.broadcast.received`        | counter   | `BroadcastListener`     | —                                |
| `ts_foundation.broadcast.handled`         | counter   | `BroadcastListener`     | `ts_foundation.broadcast.result` |
| `ts_foundation.interval.runs`             | counter   | `Interval`              | `ts_foundation.interval.result`  |
| `ts_foundation.cron.runs`                 | counter   | `Cron`                  | `ts_foundation.cron.result`      |
| `ts_foundation.issues.reported`           | counter   | `TryCatch` and others   | see below                        |

`ts_foundation.cache.result` is `hit`, `miss` or `shared`; `ts_foundation.interval.result` and
`ts_foundation.cron.result` are `ok`, `error` or `skipped`, `ts_foundation.cron.result` also `missed` for matches
older than `catch_up_ms`; `ts_foundation.broadcast.result` is `ok` or `error`. `ts_foundation.cron.runs` also carries
`ts_foundation.cron.caught_up: true` on a run made up for a missed match. The expression that matched,
`ts_foundation.cron.at`, is on the run's span event only, so a function `at` returning new expressions adds no
metric series.

`ts_foundation.split.resends` counts the parts `Split` sends again, `ts_foundation.split.rejected` the entries it
rejects. Both carry `error.type`, the error behind them, and `ts_foundation.split.reason`: `halved` or `retried` for
a part sent again, `failed` or `max_calls` for entries rejected.

`ts_foundation.dedupe.skipped` counts what `Dedupe` skipped as repeats: one per call, or the entries dropped from a
batch; its span event carries the count as `ts_foundation.dedupe.size`. Keys are never an attribute.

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

## Dashboards

The package ships Grafana dashboards on its metrics, and alert rules, in `dashboards/`
(`node_modules/@ts-foundation/otel/dashboards` once installed):

| File                    | Shows                                                                                      |
|-------------------------|--------------------------------------------------------------------------------------------|
| `overview.json`         | issues by type, level and code; timeouts; retries; tiles for the others                    |
| `broadcast.json`        | published, received, handled per channel; listener error ratio; in flight; fan-out         |
| `scheduled-runs.json`   | `Interval` and `Cron` runs by result; who takes a shared run; `Single` locks               |
| `cache-and-limits.json` | cache hit ratio; `Throttle`, `Concurrency` and `Single` waits; `Filter` and `Dedupe` skips |
| `bulk.json`             | batches sent and failed; batch size and send duration; `Split` resends, rejections         |
| `alerts.yaml`           | alert rules for Grafana's file provisioning, opt-in                                        |

Each dashboard filters by data source, service, scope and function (and channel on `broadcast.json`), links to the
others, and keeps a fixed `uid`, so importing a newer version replaces it.

They query Prometheus with the names renamed as above, and the attributes as labels, dots made underscores
(`ts_foundation_scope`, `code_function_name`, `messaging_destination_name`, `error_type`). Two labels come from the
resource: `service_name`, from `service.name`, which Prometheus's OTLP receiver adds when `service.name` is in
`otlp.promote_resource_attributes`; and `instance`, from `service.instance.id`, on the shared runs panel.

Their rates and increases run over `$__rate_interval`, and each panel's min interval is `2m`: twice the SDK's default
metric export interval of 60 seconds, so every window holds two samples. With a shorter `OTEL_METRIC_EXPORT_INTERVAL`,
lower it in the panels' query options, or set the data source's scrape interval to the export interval.

To add them:

- **Import:** Dashboards → New → Import in Grafana, upload a file, and pick the Prometheus data source.
- **File provisioning:** a dashboard provider pointing at the folder, in Grafana's `provisioning/dashboards/`:

  ```yaml
  apiVersion: 1
  providers:
    - name: ts-foundation
      folder: ts-foundation
      type: file
      options:
        path: /path/to/node_modules/@ts-foundation/otel/dashboards
  ```

`alerts.yaml` loads only when provisioned, in Grafana's `provisioning/alerting/`. Its rules name the data source as
`datasourceUid: prometheus`: replace it with the uid of yours. Thresholds and windows sit in each rule, edited in
place:

| Rule                                  | Fires when                                                         |
|---------------------------------------|--------------------------------------------------------------------|
| BroadcastListener error ratio over 5% | over 5% of a listener's messages end in an error, for 10 minutes   |
| Scheduled function without an ok run  | it ran in the last 2 hours, with no `ok` run in the last hour      |
| Spike of error-level issues           | `error` issues at triple the rate of a week earlier, for 5 minutes |
| Throttle wait p95 over 1 second       | a function's `Throttle` wait p95 over 1 second, for 10 minutes     |
| Split rejected entries at max_calls   | `Split` left entries unsent at `max_calls` in the last 10 minutes  |

The scheduled rule counts runs across every instance of a service, so a shared run another instance took is not
missing; set its windows to twice the longest period of the service's `Interval` and `Cron` methods. A message whose
handling is canceled is never counted as handled, so it stays in the in-flight panel until the process restarts.

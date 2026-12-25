# @ts-foundation/otel

## 0.2.0

### Minor Changes

- [#7](https://github.com/asmleshiy/ts-foundation/pull/7) [`427d6e8`](https://github.com/asmleshiy/ts-foundation/commit/427d6e843b4da5f98084307c130fd51f9c89bccf) Thanks [@asmleshiy](https://github.com/asmleshiy)! - `ts_foundation.cron.runs` carries `ts_foundation.cron.caught_up` on a run made up for a missed match, and
  `ts_foundation.cron.result` may be `missed`; the scheduled runs dashboard shows both. The `cron.run` span event
  carries `ts_foundation.cron.at`, the expression that matched, kept off the metric so a function `at` adds no series.

- [#7](https://github.com/asmleshiy/ts-foundation/pull/7) [`9d398d4`](https://github.com/asmleshiy/ts-foundation/commit/9d398d48b17d9c6d7ae4ebf985cf3ae404a4b429) Thanks [@asmleshiy](https://github.com/asmleshiy)! - `ts_foundation.dedupe.skipped` counts the calls and batch entries `Dedupe` skipped as repeats, its span event
  carrying `ts_foundation.dedupe.size`; the cache and limits dashboard shows it.

- [#7](https://github.com/asmleshiy/ts-foundation/pull/7) [`c61242a`](https://github.com/asmleshiy/ts-foundation/commit/c61242ae72182a60fb3402def4a827e710627f11) Thanks [@asmleshiy](https://github.com/asmleshiy)! - `Method.Split` events become metrics: `ts_foundation.split.resends`, the parts sent again, and
  `ts_foundation.split.rejected`, the entries rejected, each with `ts_foundation.split.reason` and `error.type`.
  `bulk.json` shows both, and `alerts.yaml` adds a rule for entries rejected unsent at `max_calls`.

### Patch Changes

- Updated dependencies [[`427d6e8`](https://github.com/asmleshiy/ts-foundation/commit/427d6e843b4da5f98084307c130fd51f9c89bccf), [`9d398d4`](https://github.com/asmleshiy/ts-foundation/commit/9d398d48b17d9c6d7ae4ebf985cf3ae404a4b429), [`c61242a`](https://github.com/asmleshiy/ts-foundation/commit/c61242ae72182a60fb3402def4a827e710627f11), [`6ab92dd`](https://github.com/asmleshiy/ts-foundation/commit/6ab92dde79d22a666c51dc2e66acd681ddf38f59), [`3ba5415`](https://github.com/asmleshiy/ts-foundation/commit/3ba541554e6c989be67e1586c17afb09b0f979cf), [`1b7b662`](https://github.com/asmleshiy/ts-foundation/commit/1b7b662557e6efc2c5181507017eee345a4fd163)]:
  - @ts-foundation/core@0.3.0

## 0.1.1

### Patch Changes

- Updated dependencies [[`28ec4a2`](https://github.com/asmleshiy/ts-foundation/commit/28ec4a2ecbe3401ea7bb9405166dcb5b21645d6c), [`8b85c21`](https://github.com/asmleshiy/ts-foundation/commit/8b85c2196df9f7532ad5f9c689d618924f01e258), [`153ef44`](https://github.com/asmleshiy/ts-foundation/commit/153ef4420e210b5a09d6730f21b2629bbfef891f)]:
  - @ts-foundation/core@0.2.0

## 0.1.0

### Minor Changes

- [#1](https://github.com/asmleshiy/ts-foundation/pull/1) [`a92c1d1`](https://github.com/asmleshiy/ts-foundation/commit/a92c1d109cb8847016528559c4f8cf131f1c22e3) Thanks [@asmleshiy](https://github.com/asmleshiy)! - First release: the OpenTelemetry telemetry hook for the `@ts-foundation/core` decorators: `Method.Trace` calls become
  spans, the other decorators' events span events and metrics; Grafana dashboards and alert rules ship in `dashboards/`.

### Patch Changes

- Updated dependencies [[`a92c1d1`](https://github.com/asmleshiy/ts-foundation/commit/a92c1d109cb8847016528559c4f8cf131f1c22e3), [`b6039ea`](https://github.com/asmleshiy/ts-foundation/commit/b6039eade54898ce1550445c548db30c973eda2a), [`a92c1d1`](https://github.com/asmleshiy/ts-foundation/commit/a92c1d109cb8847016528559c4f8cf131f1c22e3), [`0a1ab4d`](https://github.com/asmleshiy/ts-foundation/commit/0a1ab4d633f92535fa05f71e9d883adf08fb866b), [`a92c1d1`](https://github.com/asmleshiy/ts-foundation/commit/a92c1d109cb8847016528559c4f8cf131f1c22e3), [`126359f`](https://github.com/asmleshiy/ts-foundation/commit/126359fd29871021cd192f8323ad6a69a878faef), [`cf4e8fc`](https://github.com/asmleshiy/ts-foundation/commit/cf4e8fc8346633d9d408e6d5ef1e789f95dc3344)]:
  - @ts-foundation/core@0.1.0

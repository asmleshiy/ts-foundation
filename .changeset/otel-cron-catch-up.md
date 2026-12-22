---
"@ts-foundation/otel": minor
---

`ts_foundation.cron.runs` carries `ts_foundation.cron.caught_up` on a run made up for a missed match, and
`ts_foundation.cron.result` may be `missed`; the scheduled runs dashboard shows both. The `cron.run` span event
carries `ts_foundation.cron.at`, the expression that matched, kept off the metric so a function `at` adds no series.

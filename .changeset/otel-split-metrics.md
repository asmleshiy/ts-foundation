---
"@ts-foundation/otel": minor
---

`Method.Split` events become metrics: `ts_foundation.split.resends`, the parts sent again, and
`ts_foundation.split.rejected`, the entries rejected, each with `ts_foundation.split.reason` and `error.type`.
`bulk.json` shows both, and `alerts.yaml` adds a rule for entries rejected unsent at `max_calls`.

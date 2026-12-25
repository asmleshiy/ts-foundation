---
"@ts-foundation/core": patch
---

`Method.TryCatch` in a scope without a telemetry hook (`setTelemetry({ telemetry: null })`) no longer marks the issue
it catches as recorded, so an outer `TryCatch` whose scope has a hook records it as an exception event. Before, the
event was lost.

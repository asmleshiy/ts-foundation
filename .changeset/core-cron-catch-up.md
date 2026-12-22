---
"@ts-foundation/core": minor
---

`Method.Cron` and `Fn.Cron` take `catch_up_ms` with `shared`: the match a run takes is recorded in the scope's
`CacheStore`, and the latest match missed since, while the process was down or a run went on, runs once, at once, when
it is within the window; older ones are recorded as a `missed` run. `at` may also be a list of expressions, one
timeline, or a function returning an expression, a list or `{ at, tz }`, read while the method runs so a schedule
changes without a restart; an empty list pauses it. `cron.run` events carry `at`, the expression that matched,
`caught_up: true` on a run made up for a missed match, and the new result `missed`.

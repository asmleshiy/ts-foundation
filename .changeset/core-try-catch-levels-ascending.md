---
"@ts-foundation/core": minor
---

`Method.TryCatch` tries the logging levels from `debug` up and reports at the first whose filter matches, so a lower
level names the exceptions and `error: true` takes the rest: `{ debug: { where: [NotFoundFailure] }, error: true }`.
Before, the most severe matching level won, so the levels above needed `where_not` lists. A level taking every issue
(`true` or an empty filter) below a level that is set now throws `TypeFailure` at decoration, so a config written for
the old order, such as `{ debug: true, error: { where_not: [NotFoundFailure] } }`, fails loudly instead of reporting
everything at `debug`.

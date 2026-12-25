---
"@ts-foundation/core": minor
---

`Method.Tap` and `Fn.Tap` send entries picked from each call to a `Broadcast` channel or a sink, passing the call
through unchanged: `in` from the arguments, `out` from the result, `error` from the issue, a pick returning
`undefined` sending nothing. Each entry is a `TapEntry`, `{ kind, data, call_id, sender, method }`. Entries go in
the background unless `await` is set, and `TsFoundation.dispose()` waits for those in flight; a failing pick, sink
or publish is reported and never fails the call. Annotated picks infer the entry's type, so a channel that cannot
take those entries does not compile.

---
"@ts-foundation/core": minor
---

Issue transformers take the call's context beside the error: `IssueTransformer<P> = (e, { method, params, sender })`,
`params` the call's arguments as `Method.TryCatch` received them, so the issue a transformer builds can carry the
input the failure happened with. `transform` is typed by the method's arguments, a typed transformer inferring them
and one of other arguments failing to compile; the scope's transformers read `params` as `unknown[]`. A transformer
taking the error alone, such as `Http.issueOf`, still fits and runs as before. `Fn.TryCatch` passes the wrapper's
arguments.

Code that calls an `IssueTransformer` itself, `transformer(e)`, now passes the context too:
`transformer(e, { method, params, sender })`.

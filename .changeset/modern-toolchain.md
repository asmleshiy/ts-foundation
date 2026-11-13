---
"@ts-foundation/core": minor
"@ts-foundation/projections": minor
---

Modernize packaging and drop the `@ts-foundation/blueprints` dependency.

- Packages require Node 22 or newer.
- Packages ship ESM and CJS builds behind an `exports` map with matching `.d.ts` / `.d.cts` types.
- `@ts-foundation/core` now exports its decorators (`Method`), exceptions and operators (`Http`, `Output`, `Resolve`, `Value`), which were previously missing from the published build.
- Exception, decorator and HTTP types are plain object types; `@ts-foundation/blueprints` is no longer a dependency.
- `issueReasonDecode` no longer returns `NaN` for every part after the first.
- `Http.fromError` / `Http.throwFailure` accept an existing `FailureInstance`, matching their runtime behavior.
- `Output.fromError` converts a non-failure issue (e.g. `RejectIssue`) into a `FailureInstance` instead of storing it as a failure.

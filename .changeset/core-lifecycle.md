---
"@ts-foundation/core": minor
---

New subpath `@ts-foundation/core/lifecycle`, also re-exported from the root: setup, scopes and shutdown.

- `TsFoundation.setLogger`, `setStore`, `setTelemetry`, `setTransformers`, `setCacheSweep` and `reset` configure the
  global scope, the scope of every decorator that names none.
- `TsFoundation.newScope({ name })` makes a scope of its own, configured with the same methods, for a library, a module
  or a test; `scope.Method` and `scope.Fn` hold the decorators bound to it. `TsFoundation.scopes(list)` sets one
  logger, telemetry hook or transformers on several scopes.
- `TsFoundation.dispose(target?)` settles what the decorators hold in memory, all of it or a scope's, an instance's or
  a wrapper's: batches are sent, queued calls canceled, scheduled runs and listeners stopped.
- The `Logger` and `Telemetry` interfaces a logger or a telemetry hook implements.

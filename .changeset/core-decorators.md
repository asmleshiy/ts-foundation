---
"@ts-foundation/core": minor
---

New subpath `@ts-foundation/core/decorators`, also re-exported from the root: cross-cutting behaviour of a method put
on its declaration.

- `Method`: `Args`, `Broadcast`, `BroadcastListener`, `Bulk`, `Concurrency`, `Cron`, `Delay`, `Filter`, `HashTable`,
  `Instance`, `Interval`, `Once`, `Retry`, `Return`, `Single`, `Throttle`, `Timeout`, `Trace`, `TryCatch`, and
  `Method.forget` to drop a cached result.
- `Args` and `Return` take a Standard Schema of any library, one that is a function such as an ArkType type included,
  or a function converting the value.
- Each works with standard decorators and with `experimentalDecorators`; a sync method under an async-only decorator
  fails to compile.
- `Fn` holds the same decorators as function wrappers, and `Fn.compose` applies a stack of them in one call.
- `Class.StaticInterface<T>()` checks a class's static side; `Class.Active()` starts the scheduled and listening
  methods of each instance under legacy decorators.
- `by` gives a call a group of its own: a queue, a window, a lock or a cache entry per value.
- `shared` moves the state of `Instance`, `HashTable`, `Single`, `Interval`, `Cron`, `Throttle` and `Bulk` to a store
  shared by every process; `Broadcast` and `BroadcastListener` always use the bus store.
- An `AbortSignal` among a call's arguments cancels it with `OperationCanceledIssue`; `Timeout` passes down a signal
  that also aborts at its deadline.

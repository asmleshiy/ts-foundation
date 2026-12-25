---
"@ts-foundation/core": minor
---

`Method.Dedupe` and `Fn.Dedupe` skip a repeat within `ttl_ms`: `key` dedupes a whole call, `entries` the entries of
a batch, the first parameter, the method getting a new array of those not seen. A repeat resolves to `undefined`, or
with `error: true` rejects with `OperationAbortedIssue`; a failed or canceled call frees its keys. With `shared`,
keys live in the `LockStore` as `{ name: shared, id: 'dedupe:<key>' }`, acquired for `ttl_ms` and never renewed;
without it, in the process per instance, capped by `max_keys`. Each skip records a `deduped` event with `size`.

`Dedupe.forget({ key, shared })` frees a shared key before its `ttl_ms`. It uses `LockStore.delete`, a new optional
method that frees a lock whoever holds it; `MemoryLockStore` implements it.

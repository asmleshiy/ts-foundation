---
"@ts-foundation/core": minor
---

New subpath `@ts-foundation/core/stores`, also re-exported from the root: what the decorators' shared mode needs from
an external store.

- The interfaces `CacheStore`, `LockStore`, `RateStore`, `QueueStore` and `BusStore`, each method taking one args
  object of its own type, and the key type `StoreKey` (`{ name, id? }`).
- An in-memory implementation of each: `MemoryCacheStore`, `MemoryLockStore`, `MemoryRateStore`, `MemoryQueueStore`
  and `MemoryBusStore`.
- Values cross the interfaces as JSON strings, so a cached object is a copy and a value JSON cannot encode is not
  stored.

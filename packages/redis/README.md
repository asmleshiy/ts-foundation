# @ts-foundation/redis

Redis adapters for the stores of `@ts-foundation/core`: cache, lock, rate, queue and bus. They back the shared modes
of the decorators (`Instance`, `HashTable`, `Single`, `Interval`, `Cron`, `Throttle` and `Bulk` with `shared`, and
`Broadcast`), so every process of a service shares one cache, one lock and one rate window. Cluster-safe.

```sh
pnpm add @ts-foundation/redis @ts-foundation/core ioredis
```

```ts
import { TsFoundation } from '@ts-foundation/core/lifecycle'
import { RedisBusStore, redisStores } from '@ts-foundation/redis'
import { Redis } from 'ioredis'

const client = new Redis(process.env.REDIS_URL as string)

TsFoundation.setStore(redisStores({
  client,
  prefix: 'billing:',
}))

TsFoundation.setStore({
  bus: new RedisBusStore({
    client,
    subscriber: client.duplicate(),
  }),
})
```

Requires Redis 7.0 or later (Valkey 7.2 or later) and `ioredis` 5 or 6.

## Stores

| Class             | Store        | Backs                                                                        |
|-------------------|--------------|------------------------------------------------------------------------------|
| `RedisCacheStore` | `CacheStore` | shared `Method.Instance` and `Method.HashTable`                              |
| `RedisLockStore`  | `LockStore`  | shared `Method.Single`, `Method.Interval` and `Method.Cron`                  |
| `RedisRateStore`  | `RateStore`  | shared `Method.Throttle`                                                     |
| `RedisQueueStore` | `QueueStore` | shared `Method.Bulk`                                                         |
| `RedisBusStore`   | `BusStore`   | `Broadcast`, `BroadcastListener`, `Method.forget({ name })` across processes |

`redisStores({ client, prefix })` gives `{ cache, lock, queue, rate }` on one client and prefix, for
`TsFoundation.setStore`; `setStore` keeps the stores it is not given, so the classes can be mixed with other
backends.

### The client

Each store takes an `ioredis` client: standalone, Sentinel or `Cluster`. The application owns it: a store never
opens, closes or reconfigures it, and adds no commands to it. `RedisBusStore` also takes a `subscriber`, a second
client, since a subscribed Redis connection runs nothing else.

### Keys

`prefix` is required and starts every key a store writes; end it with a separator (`'billing:'`). An empty prefix,
or one holding `{` or `}`, throws `TypeFailure`; so does a `shared` name holding `{` or `}`.

| Store             | Key                                                                      |
|-------------------|--------------------------------------------------------------------------|
| `RedisCacheStore` | `<prefix>{<name>}:cache[:<id>]`, `<prefix>{<name>}:generation`           |
| `RedisLockStore`  | `<prefix>{<name>}:lock[:<id>]`                                           |
| `RedisRateStore`  | `<prefix>{<name>}:rate[:<id>]`                                           |
| `RedisQueueStore` | `<prefix>{<name>}:queue[:<id>]`, a stream                                |
| `RedisBusStore`   | `<namespace>:{<channel>}:stream`, announced on `<namespace>:{<channel>}` |

- Every command and script touches one key, and the keys of one name share the hash tag `{<name>}`, so a store
  works on a Redis Cluster as on a single node.
- Nothing uses `KEYS` or `SCAN`. Cache values, locks and rate windows expire; a queue entry stays until it is
  acknowledged, a bus stream is trimmed to `max_length`, and a cache generation stays.
- Scripts run with `EVALSHA`, falling back to `EVAL` after a restart, a failover or on a new cluster node.

### Behaviour

- **Cache:** a value expires with its `ttl_ms`. Clearing a name (`Method.forget`) increments its generation, an
  integer without expiry; an eviction policy dropping keys without a TTL (`allkeys-*`) can evict it and let one
  stale write through.
- **Lock:** a lock is a key set with a random token and `ttl_ms`; it is extended and released only by its holder,
  and `delete` frees it whoever holds it.
  Replication is asynchronous, so a failover right after a grant can let a second process take the lock: fine for
  "do not do the work twice", not for correctness-critical exclusion. There is no Redlock.
- **Rate:** a window is a sorted set of start times, counted on the Redis server's clock, one clock for every
  process.
- **Queue:** a queue is a stream with one consumer group. An entry claimed but not acknowledged within `ttl_ms` is
  claimed again, so every process passes the same `ttl_ms` for one queue, as the decorator does.
- **Bus:** a message is appended to the channel's stream, trimmed to about `max_length`, and announced with
  `PUBLISH`; each subscription also reads its stream every `poll_ms`, so a lost announcement delays a message by
  `poll_ms` at most. Without a group, a subscription reads the messages sent after it subscribed, in order; with a
  group, each message goes to one subscription, taken over by another after `claim_ttl_ms` idle.

| `RedisBusStore` option | Default       | What it is                                                                 |
|------------------------|---------------|----------------------------------------------------------------------------|
| `client`               |               | the client commands run on                                                 |
| `subscriber`           |               | a second client the store subscribes with                                  |
| `namespace`            | `'broadcast'` | holds the channels, outside any prefix: services sharing a channel use one |
| `max_length`           | `10_000`      | the messages a channel's stream is trimmed to, about                       |
| `poll_ms`              | `1_000`       | how often a subscription reads its stream when nothing wakes it            |
| `claim_ttl_ms`         | `30_000`      | how long a group message stays idle before another subscription takes it   |

### Inspecting the stores

The stores write plain Redis strings, sorted sets and streams, so a generic Redis viewer, such as RedisInsight or
Another Redis Desktop Manager, shows their state on a single node and on a Cluster. Read-only commands answer the
usual questions:

| Store | Redis type                      | Value                                            | Read with          |
|-------|---------------------------------|--------------------------------------------------|--------------------|
| cache | string; `generation` an integer | JSON `{"value": …}`: the result, or its `encode` | `GET`, `PTTL`      |
| lock  | string                          | the holder's token, a random UUID                | `GET`, `PTTL`      |
| rate  | sorted set                      | a member per call, scored by its start in ms     | `ZCOUNT`           |
| queue | stream, group `ts-foundation`   | JSON `{"value": { entry }}` in the field `v`     | `XLEN`, `XPENDING` |
| bus   | stream per channel              | each envelope, JSON, in the field `v`            | `XINFO GROUPS`     |

- **Cache:** a shared result always has a `ttl_ms`, so `PTTL` is the time it has left. The `generation` key counts
  the clears of the name (`Method.forget`): a result computed before a clear is not written after it.
- **Lock:** a key that exists is a held lease; `PTTL` is the time left, renewed while the run goes on. The token does
  not say which process holds it.
- **Rate:** scores are on the Redis server's clock (`TIME`); `ZCOUNT <key> <now - per_ms> +inf` counts the calls in
  the window, those held against the limit.
- **Queue:** an entry's envelope also holds its `group` with `by`. `XPENDING <key> ts-foundation` gives the items
  claimed and not yet acknowledged, the oldest first; `XLEN` all items still in the stream.
- **Bus:** a consumer group per listener `group`. `XINFO GROUPS <namespace>:{<channel>}:stream` gives, per group, its
  consumers, pending messages and `lag`, the messages not yet read. `XINFO CONSUMERS` lists the consumers of a group,
  one per subscription, named by a random UUID: a `BroadcastListener` with `concurrency` shows that many per process. A
  consumer is deleted when it stops with nothing pending.

A viewer's tree splits keys on `:`, so the keys of one `shared` name sit together under `<prefix>{<name>}`, and the
bus under its namespace. `SCAN` over a large keyspace is slow: match on the prefix or the namespace. Cached values
hold whatever the method returned, secrets included, so access to the viewer is access to them.

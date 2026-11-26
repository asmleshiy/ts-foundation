import {
  QueueAckArgs,
  QueueClaimArgs,
  QueueEntry,
  QueueExtendArgs,
  QueuePushArgs,
  QueueStore,
} from '@ts-foundation/core/stores'

import { runScript, scriptOf } from './script'
import { pxOf, RedisStore } from './store'
import { RedisStoreArgs } from './types'

const GROUP = 'ts-foundation'
const CONSUMER = 'ts-foundation'
const FIELD = 'v'
const STREAM_ID = /^\d+-\d+$/

const ENSURE_GROUP = 'pcall(redis.call, \'XGROUP\', \'CREATE\', KEYS[1], ARGV[1], \'0\', \'MKSTREAM\')'

const PUSH = scriptOf(`
for i = 2, #ARGV do
  redis.call('XADD', KEYS[1], '*', ARGV[1], ARGV[i])
end
return #ARGV - 1
`)

const CLAIM = scriptOf(`
${ ENSURE_GROUP }
local limit = tonumber(ARGV[4])
local entries = {}
local cursor = '0-0'

repeat
  local claimed = redis.call('XAUTOCLAIM', KEYS[1], ARGV[1], ARGV[2], ARGV[3], cursor, 'COUNT', limit - #entries)
  cursor = claimed[1]
  for _, entry in ipairs(claimed[2]) do
    if entry[2] then table.insert(entries, entry) end
  end
  if #claimed[3] > 0 then
    redis.call('XACK', KEYS[1], ARGV[1], unpack(claimed[3]))
  end
until cursor == '0-0' or #entries >= limit

if #entries < limit then
  local fresh = redis.call('XREADGROUP', 'GROUP', ARGV[1], ARGV[2], 'COUNT', limit - #entries, 'STREAMS', KEYS[1], '>')
  if fresh then
    for _, entry in ipairs(fresh[1][2]) do table.insert(entries, entry) end
  end
end

return entries
`)

const EXTEND = scriptOf(`
${ ENSURE_GROUP }
return redis.call('XCLAIM', KEYS[1], ARGV[1], ARGV[2], 0, unpack(ARGV, 3))
`)

const ACK = scriptOf(`
${ ENSURE_GROUP }
redis.call('XACK', KEYS[1], ARGV[1], unpack(ARGV, 2))
return redis.call('XDEL', KEYS[1], unpack(ARGV, 2))
`)

type StreamEntry = [id: string, fields: string[]]

/**
 * @description The ids that can name a stream entry; any other id names none, so it is skipped as missing.
 */
const streamIds = (ids: string[]): string[] => ids.filter(id => STREAM_ID.test(id))

/**
 * @description A `QueueStore` on Redis Streams: entries in `<prefix>{<name>}:queue[:<id>]`, read through one
 * consumer group, `ts-foundation`, created on first use from the start of the stream. A claim lasts while an
 * entry stays idle: `claim` takes entries idle for its `ttl_ms` (`XAUTOCLAIM`), then new ones
 * (`XREADGROUP`); `extend` resets the idle time, whatever its `ttl_ms`; `ack` acknowledges and deletes. Every process must pass the
 * same `ttl_ms` for one key, as the decorators do. An emptied stream stays, holding no entries.
 */
export class RedisQueueStore extends RedisStore implements QueueStore {

  constructor (args: RedisStoreArgs) {
    super('RedisQueueStore', 'queue', args)
  }

  async push ({ key, values }: QueuePushArgs): Promise<void> {
    if (!values.length) return

    await runScript({
      args: [FIELD, ...values],
      client: this.client,
      keys: [this.keyOf(key)],
      script: PUSH,
    })
  }

  async claim ({ key, limit, ttl_ms }: QueueClaimArgs): Promise<QueueEntry[]> {
    if (limit < 1) return []

    const entries = await runScript({
      args: [GROUP, CONSUMER, pxOf(ttl_ms), Math.floor(limit)],
      client: this.client,
      keys: [this.keyOf(key)],
      script: CLAIM,
    }) as StreamEntry[]

    return entries.map(([id, fields]) => ({
      id,
      value: fields[1] ?? '',
    }))
  }

  async extend ({ ids, key }: QueueExtendArgs): Promise<void> {
    const entries = streamIds(ids)

    if (!entries.length) return

    await runScript({
      args: [GROUP, CONSUMER, ...entries, 'JUSTID'],
      client: this.client,
      keys: [this.keyOf(key)],
      script: EXTEND,
    })
  }

  async ack ({ ids, key }: QueueAckArgs): Promise<void> {
    const entries = streamIds(ids)

    if (!entries.length) return

    await runScript({
      args: [GROUP, ...entries],
      client: this.client,
      keys: [this.keyOf(key)],
      script: ACK,
    })
  }

}

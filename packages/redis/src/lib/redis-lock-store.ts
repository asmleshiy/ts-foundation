import { randomUUID } from 'node:crypto'

import {
  LockAcquireArgs,
  LockDeleteArgs,
  LockExtendArgs,
  LockReleaseArgs,
  LockStore,
} from '@ts-foundation/core/stores'

import { runScript, scriptOf } from './script'
import { pxOf, RedisStore } from './store'
import { RedisStoreArgs } from './types'

const EXTEND = scriptOf(`
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('PEXPIRE', KEYS[1], ARGV[2])
end
return 0
`)

const RELEASE = scriptOf(`
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
end
return 0
`)

/**
 * @description A `LockStore` on Redis: the token of the holder in `<prefix>{<name>}:lock`, set with `NX PX`;
 * `extend` and `release` act only while the token still holds it. Replication is asynchronous, so a failover
 * right after a grant can let a second holder in: enough to avoid doing work twice, not for exclusion that
 * correctness depends on.
 */
export class RedisLockStore extends RedisStore implements LockStore {

  constructor (args: RedisStoreArgs) {
    super('RedisLockStore', 'lock', args)
  }

  async acquire ({ key, ttl_ms }: LockAcquireArgs): Promise<string | undefined> {
    const token = randomUUID()
    const set = await this.client.set(this.keyOf(key), token, 'PX', pxOf(ttl_ms), 'NX')

    return set === 'OK' ? token : undefined
  }

  async delete ({ key }: LockDeleteArgs): Promise<void> {
    await this.client.del(this.keyOf(key))
  }

  async extend ({ key, token, ttl_ms }: LockExtendArgs): Promise<boolean> {
    const extended = await runScript({
      args: [token, pxOf(ttl_ms)],
      client: this.client,
      keys: [this.keyOf(key)],
      script: EXTEND,
    })

    return extended === 1
  }

  async release ({ key, token }: LockReleaseArgs): Promise<void> {
    await runScript({
      args: [token],
      client: this.client,
      keys: [this.keyOf(key)],
      script: RELEASE,
    })
  }

}

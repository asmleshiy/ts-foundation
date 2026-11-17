import { Cluster, Redis } from 'ioredis'

/**
 * @description A standalone, Sentinel or Cluster client; the application owns it, the adapters never open,
 * close or reconfigure it.
 */
export type RedisClient = Cluster | Redis

/**
 * @description `prefix` starts every key the adapter writes (`'billing:'`); it is required, and may not be
 * empty or hold `{` or `}`.
 */
export type RedisStoreArgs = {
  client: RedisClient
  prefix: string
}

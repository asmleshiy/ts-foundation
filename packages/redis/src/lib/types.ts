import { Cluster, Redis } from 'ioredis'

/**
 * @description A standalone, Sentinel or Cluster client; the application owns it, the adapters never open,
 * close or reconfigure it.
 */
export type RedisClient = Cluster | Redis

/**
 * @description The args of the store adapters and `redisStores`.
 */
export type RedisStoreArgs = {

  /**
   * The client the adapter runs its commands on, owned by the application.
   */
  client: RedisClient

  /**
   * Starts every key the adapter writes (`'billing:'`); not empty, without `{` or `}`.
   */
  prefix: string
}

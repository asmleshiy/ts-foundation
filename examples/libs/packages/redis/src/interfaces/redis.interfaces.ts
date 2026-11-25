import type { Redis } from 'ioredis'

/**
 * @description The app's Redis, connected before the app listens and closed on shutdown, after every module's
 * `beforeApplicationShutdown`. Keys are under the root prefix, or under the root and the path of the
 * `RedisModule.forFeature({ path })` the injecting module imports.
 */
export interface RedisService {

  /**
   * @description The shared connection, every key prefixed; patterns (`KEYS`, `SCAN`) are not. Subscribing, blocking
   * commands and `WATCH` take a `duplicate()`, since they hold the connection.
   */
  readonly client: Redis

  /**
   * @description A connection of its own to the same server, with the same prefix, connected and closed with the
   * others.
   */
  duplicate (): Promise<Redis>
}

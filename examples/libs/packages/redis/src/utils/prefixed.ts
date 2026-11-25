import { TypeFailure } from '@ts-foundation/core/exceptions'
import type { Redis } from 'ioredis'

import { RedisPrefixedArgs } from '../types/redis.types'

const PATH = /^[\w.-]+$/

/**
 * @description `client` with every key under `prefix`, on the same connection: ioredis prefixes the keys of a command
 * itself, reading `options.keyPrefix` when the command is built, so only `options` is replaced; every other property,
 * and any write, goes to the client. Patterns (`KEYS`, `SCAN`) are not prefixed.
 */
export const prefixedOf = ({ client, prefix }: RedisPrefixedArgs): Redis => {
  const options = {
    ...client.options,
    keyPrefix: prefix,
  }

  return new Proxy(client, {
    get: (target, property, receiver) => property === 'options'
      ? options
      : Reflect.get(target, property, receiver),
  })
}

/**
 * @description Throws `TypeFailure` unless `path` is letters, digits, `_`, `.` or `-`: no `:` splitting the key space,
 * no `{` or `}` a Redis Cluster reads as a hash tag.
 */
export const checkPath = (path: unknown): void => {
  if (typeof path !== 'string' || !PATH.test(path)) {
    throw new TypeFailure({ message: 'RedisModule.forFeature takes a path of letters, digits, _, . or -' })
  }
}

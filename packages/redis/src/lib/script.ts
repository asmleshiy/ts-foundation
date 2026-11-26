import { createHash } from 'node:crypto'

import { RedisClient } from './types'

export type Script = {
  lua: string
  sha: string
}

export type RunScriptArgs = {
  args: (number | string)[]
  client: RedisClient
  keys: string[]
  script: Script
}

/**
 * @description A Lua script with its SHA-1, computed once.
 */
export const scriptOf = (lua: string): Script => ({
  lua,
  sha: createHash('sha1').update(lua).digest('hex'),
})

const isNoScript = (error: unknown): boolean => error instanceof Error && error.message.startsWith('NOSCRIPT')

/**
 * @description Runs a script on its keys with `EVALSHA`, and with `EVAL` when the server does not hold it (after a
 * restart, a failover, on a new cluster node), which loads it for the next call. On a cluster the keys must share
 * one slot: one hash tag.
 */
export const runScript = async ({ args, client, keys, script }: RunScriptArgs): Promise<unknown> => {
  try {
    return await client.evalsha(script.sha, keys.length, ...keys, ...args)
  }
  catch (error) {
    if (!isNoScript(error)) throw error

    return client.eval(script.lua, keys.length, ...keys, ...args)
  }
}

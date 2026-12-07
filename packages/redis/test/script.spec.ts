import { faker } from '@faker-js/faker'
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
} from 'vitest'

import { runScript, scriptOf } from '../src/lib/script'

import {
  CONTAINER_TIMEOUT_MS,
  flushScripts,
  REDIS_TARGETS,
  StartedRedis,
} from './helpers/containers'

const ECHO = scriptOf('return { KEYS[1], ARGV[1] }')
const ECHO_KEYS = scriptOf('return { KEYS[1], KEYS[2], ARGV[1] }')
const FAILING = scriptOf('return redis.error_reply(ARGV[1])')

describe.each(REDIS_TARGETS)('runScript on %s', (_name, start) => {

  let redis: StartedRedis
  let key: string
  let other: string
  let value: string

  beforeAll(async () => {
    redis = await start()
  }, CONTAINER_TIMEOUT_MS)

  afterAll(async () => {
    await redis.stop()
  })

  beforeAll(() => {
    const tag = faker.string.alpha(10)

    key = `test:{${ tag }}:cache`
    other = `test:{${ tag }}:generation`
    value = faker.string.alpha(10)
  })

  describe('when the server holds the script', () => {

    it('should run it on its key', async () => {
      // Given: a first run loads it
      await runScript({
        args: [value],
        client: redis.client,
        keys: [key],
        script: ECHO,
      })

      // When:
      const sut = await runScript({
        args: [value],
        client: redis.client,
        keys: [key],
        script: ECHO,
      })

      // Then:
      expect(sut).toEqual([key, value])
    })

  })

  describe('when the script takes several keys', () => {

    it('should pass every key in order', async () => {
      // When:
      const sut = await runScript({
        args: [value],
        client: redis.client,
        keys: [key, other],
        script: ECHO_KEYS,
      })

      // Then:
      expect(sut).toEqual([key, other, value])
    })

  })

  describe('when the server dropped the script', () => {

    it('should load it again and run it', async () => {
      // Given:
      await flushScripts(redis.client)

      // When:
      const sut = await runScript({
        args: [value],
        client: redis.client,
        keys: [key],
        script: ECHO,
      })

      // Then:
      expect(sut).toEqual([key, value])
    })

  })

  describe('when the script fails', () => {

    it('should reject with its error', async () => {
      // When:
      const sut = runScript({
        args: [value],
        client: redis.client,
        keys: [key],
        script: FAILING,
      })

      // Then:
      await expect(sut).rejects.toThrow(value)
    })

  })

})

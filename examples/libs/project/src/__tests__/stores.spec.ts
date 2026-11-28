import { faker } from '@faker-js/faker'
import {
  INestApplication,
  Logger,
  Module,
} from '@nestjs/common'
import type { RedisService } from '@packages/redis'
import { REDIS_SERVICE } from '@packages/redis'
import { Config } from '@ts-foundation/config'
import { TsFoundation, TsFoundationStores } from '@ts-foundation/core/lifecycle'
import {
  RedisBusStore,
  RedisCacheStore,
  RedisLockStore,
  RedisQueueStore,
  RedisRateStore,
} from '@ts-foundation/redis'
import { Redis } from 'ioredis'
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import { Project } from '..'

vi.mock('pino', async original => ({
  ...await original<typeof import('pino')>(),
  pino: () => ({
    debug: vi.fn(),
    error: vi.fn(),
    flush: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
  }),
}))

@Module({})
class SomeModule {}

const urlOf = (): string => (JSON.parse(process.env.REDIS_CONFIG_JSON ?? '{}') as { url: string }).url

describe('Project stores', () => {

  let sut: INestApplication

  let namespace: string
  let raw: Redis
  let stores: TsFoundationStores

  beforeAll(async () => {
    const project = `project-${ faker.string.alphanumeric(8).toLowerCase() }`

    Logger.overrideLogger(false)
    Config.reset()
    vi.stubEnv('PROJECT_NAME', project)
    vi.stubEnv('PROJECT_ENV', 'dev')
    vi.stubEnv('PROJECT_PORT', '0')
    namespace = `${ project }-dev`
    raw = new Redis(urlOf())

    const setStore = vi.spyOn(TsFoundation, 'setStore')

    sut = await Project.bootstrap({ module: SomeModule })

    const [[set]] = setStore.mock.calls as [[TsFoundationStores]]

    stores = set
  })

  afterAll(async () => {
    await sut.close()
    raw.disconnect()
    vi.unstubAllEnvs()
    Config.reset()
    TsFoundation.reset()
  })

  describe('when the app starts', () => {

    it('should set every store of the library on Redis', () => {
      // Then:
      expect(stores).toEqual({
        bus: expect.any(RedisBusStore),
        cache: expect.any(RedisCacheStore),
        lock: expect.any(RedisLockStore),
        queue: expect.any(RedisQueueStore),
        rate: expect.any(RedisRateStore),
      })
    })

    it('should keep the stores\' keys under the namespace and stores:', async () => {
      // Given:
      const name = `stores.${ faker.string.alpha(8) }`

      // When:
      const token = await stores.lock?.acquire({
        key: { name },
        ttl_ms: 5_000,
      })

      // Then:
      expect(await raw.get(`${ namespace }:stores:{${ name }}:lock`)).toBe(token)
    })

    it('should deliver a message on the bus, the store client still running commands', async () => {
      // Given:
      const channel = `stores.${ faker.string.alpha(8) }`
      const message = faker.string.alpha(10)
      const handler = vi.fn()
      const unsubscribe = await stores.bus?.subscribe({
        channel,
        handler,
      })

      // When:
      await stores.bus?.publish({
        channel,
        message,
      })

      // Then:
      await vi.waitFor(() => {
        expect(handler).toHaveBeenCalledExactlyOnceWith(message)
      })
      await expect(stores.cache?.get({ key: { name: channel } })).resolves.toEqual({ generation: '0' })
      await unsubscribe?.()
    })

  })

  describe('when the app shuts down', () => {

    it('should dispose the library while Redis is still connected', async () => {
      // Given:
      const app = await Project.bootstrap({ module: SomeModule })
      const { client } = app.get<RedisService>(REDIS_SERVICE)
      const { dispose } = TsFoundation
      const replies: string[] = []

      vi
        .spyOn(TsFoundation, 'dispose')
        .mockImplementation(async target => {
          replies.push(await client.ping().catch((e: unknown) => String(e)))

          return dispose(target)
        })

      // When:
      await app.close()

      // Then:
      expect(replies).toEqual(['PONG'])
    })

  })

})

import { AppEnv } from '@examples/core'
import { faker } from '@faker-js/faker'
import {
  INestApplication,
  Inject,
  Injectable,
  Logger,
  Module,
} from '@nestjs/common'
import { FastifyAdapter } from '@nestjs/platform-fastify'
import { Test, TestingModuleOptions } from '@nestjs/testing'
import type { BootstrapManager } from '@packages/bootstrap'
import { BOOTSTRAP_MANAGER, BootstrapModule } from '@packages/bootstrap'
import { ConfModule } from '@packages/conf'
import { Config } from '@ts-foundation/config'
import { TypeFailure, ValidationFailure } from '@ts-foundation/core/exceptions'
import { sleep } from '@ts-foundation/core/utils'
import { Redis } from 'ioredis'
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import type { RedisService } from '..'
import { REDIS_SERVICE, RedisModule } from '..'

@Injectable()
class RootHolder {

  constructor (
    @Inject(REDIS_SERVICE)
    readonly redisService: RedisService,
  ) {}

}

@Injectable()
class ProductsHolder {

  constructor (
    @Inject(REDIS_SERVICE)
    readonly redisService: RedisService,
  ) {}

}

@Injectable()
class OtherProductsHolder {

  constructor (
    @Inject(REDIS_SERVICE)
    readonly redisService: RedisService,
  ) {}

}

@Injectable()
class OrdersHolder {

  constructor (
    @Inject(REDIS_SERVICE)
    readonly redisService: RedisService,
  ) {}

}

@Module({
  imports: [RedisModule.forFeature({ path: 'products' })],
  providers: [ProductsHolder],
})
class ProductsModule {}

@Module({
  imports: [RedisModule.forFeature({ path: 'products' })],
  providers: [OtherProductsHolder],
})
class OtherProductsModule {}

@Module({
  imports: [RedisModule.forFeature({ path: 'orders' })],
  providers: [OrdersHolder],
})
class OrdersModule {}

type BootArgs = {
  algorithm?: TestingModuleOptions['moduleIdGeneratorAlgorithm']
  project: string
}

type Booted = {
  app: INestApplication
  created: () => Promise<void>
}

const boot = async ({ algorithm, project }: BootArgs): Promise<Booted> => {
  const moduleRef = await Test
    .createTestingModule({
      imports: [
        ConfModule.forRoot(),
        BootstrapModule.forRoot(),
        RedisModule.forRoot(),
        OrdersModule,
        OtherProductsModule,
        ProductsModule,
      ],
      providers: [RootHolder],
    }, { moduleIdGeneratorAlgorithm: algorithm })
    .compile()
  const app = moduleRef.createNestApplication(new FastifyAdapter())

  await app.init()

  return {
    app,
    created: () => app
      .get<BootstrapManager>(BOOTSTRAP_MANAGER)
      .created({
        app,
        settings: {
          env: AppEnv.Dev,
          port: 0,
          project,
        },
      }),
  }
}

/**
 * More than ioredis's first retry delays (50 ms, then 100 ms), so a client still reconnecting would retry within it.
 */
const RETRY_MS = 500

const projectName = (): string => `project-${ faker.string.alphanumeric(8).toLowerCase() }`

const urlOf = (): string => (JSON.parse(process.env.REDIS_CONFIG_JSON ?? '{}') as { url: string }).url

describe(RedisModule, () => {

  let raw: Redis

  beforeAll(() => {
    Logger.overrideLogger(false)
    raw = new Redis(urlOf())
  })

  afterAll(() => {
    raw.disconnect()
  })

  describe('when the app is created', () => {

    let sut: Booted

    let namespace: string
    let value: string

    beforeAll(async () => {
      const project = projectName()

      namespace = `${ project }-${ AppEnv.Dev }`
      sut = await boot({ project })
      await sut.created()
    })

    afterAll(async () => {
      await sut.app.close()
    })

    beforeEach(() => {
      value = faker.string.alpha(10)
    })

    describe('happy path', () => {

      it('should keep the keys of a module without a path under the namespace', async () => {
        // Given:
        const { client } = sut.app.get(RootHolder).redisService

        // When:
        await client.set('root', value)

        // Then:
        expect(await raw.get(`${ namespace }:root`)).toBe(value)
      })

      it('should keep the keys of a module importing forFeature under the namespace and its path', async () => {
        // Given:
        const { client } = sut.app.get(ProductsHolder).redisService

        // When:
        await client.set('item', value)

        // Then:
        expect(await raw.get(`${ namespace }:products:item`)).toBe(value)
      })

      it('should prefix the keys a script names', async () => {
        // Given:
        const { client } = sut.app.get(ProductsHolder).redisService

        // When:
        await client.eval('return redis.call(\'SET\', KEYS[1], ARGV[1])', 1, 'script', value)

        // Then:
        expect(await raw.get(`${ namespace }:products:script`)).toBe(value)
      })

      it('should prefix the keys of a pipeline', async () => {
        // Given:
        const { client } = sut.app.get(ProductsHolder).redisService

        // When:
        await client
          .pipeline()
          .set('piped', value)
          .exec()

        // Then:
        expect(await raw.get(`${ namespace }:products:piped`)).toBe(value)
      })

      it('should give each forFeature module a service of its own, the same path sharing its keys', async () => {
        // Given:
        const products = sut.app.get(ProductsHolder).redisService
        const other = sut.app.get(OtherProductsHolder).redisService

        // When:
        await products.client.set('shared', value)

        // Then:
        expect(other).not.toBe(products)
        expect(await other.client.get('shared')).toBe(value)
      })

      it('should keep the keys of two paths apart', async () => {
        // Given:
        const products = sut.app.get(ProductsHolder).redisService
        const orders = sut.app.get(OrdersHolder).redisService

        // When:
        await products.client.set('apart', value)

        // Then:
        expect(await orders.client.get('apart')).toBeNull()
      })

      it('should run every client on one connection', () => {
        // When:
        const root = sut.app.get(RootHolder).redisService.client
        const products = sut.app.get(ProductsHolder).redisService.client

        // Then:
        expect(products.options.keyPrefix).toBe(`${ namespace }:products:`)
        expect(root.options.keyPrefix).toBe(`${ namespace }:`)
        expect(products.status).toBe('ready')
        expect(root.stream).toBe(products.stream)
      })

      it('should give the same client on every read', () => {
        // Given:
        const { redisService } = sut.app.get(ProductsHolder)

        // Then:
        expect(redisService.client).toBe(redisService.client)
      })

      it('should give a duplicate a connection of its own under the same prefix', async () => {
        // Given:
        const { redisService } = sut.app.get(ProductsHolder)

        // When:
        const duplicate = await redisService.duplicate()

        await duplicate.set('duplicated', value)

        // Then:
        expect(duplicate.status).toBe('ready')
        expect(duplicate.stream).not.toBe(redisService.client.stream)
        expect(await raw.get(`${ namespace }:products:duplicated`)).toBe(value)
      })

    })

  })

  describe('when the app shuts down', () => {

    it('should quit every connection', async () => {
      // Given:
      const sut = await boot({ project: projectName() })

      await sut.created()

      const { redisService } = sut.app.get(ProductsHolder)
      const duplicate = await redisService.duplicate()

      // When:
      await sut.app.close()

      // Then: a quit connection ends once the server closes it
      await vi.waitFor(() => {
        expect(redisService.client.status).toBe('end')
        expect(duplicate.status).toBe('end')
      })
    })

  })

  describe('when Nest tells modules apart by their metadata', () => {

    it('should still give two forFeature modules of one path a service each', async () => {
      // Given:
      const sut = await boot({
        algorithm: 'deep-hash',
        project: projectName(),
      })

      await sut.created()

      // When:
      const products = sut.app.get(ProductsHolder).redisService
      const other = sut.app.get(OtherProductsHolder).redisService

      // Then:
      expect(other).not.toBe(products)
      await sut.app.close()
    })

  })

  describe('when the app is not created yet', () => {

    it('should throw TypeFailure for the client', async () => {
      // Given:
      const sut = await boot({ project: projectName() })

      // When:
      const read = (): Redis => sut.app.get(ProductsHolder).redisService.client

      // Then:
      expect(read).toThrow(new TypeFailure({ message: 'Redis is reachable once the app is created' }))
      await sut.app.close()
    })

  })

  describe('when the server is unreachable', () => {

    let sut: Booted

    beforeEach(async () => {
      vi.stubEnv('REDIS_CONFIG_JSON', JSON.stringify({ url: 'redis://127.0.0.1:1' }))
      Config.reset()
      sut = await boot({ project: projectName() })
    })

    afterEach(() => {
      vi.unstubAllEnvs()
      Config.reset()
    })

    it('should stop the startup', async () => {
      // When:
      const created = sut.created()

      // Then:
      await expect(created).rejects.toThrow()
      await sut.app.close()
    })

    it('should stop reconnecting once the app shuts down', async () => {
      // Given:
      await sut.created().catch(() => undefined)

      const reconnecting = vi.fn()

      sut.app
        .get(RootHolder)
        .redisService
        .client
        .on('reconnecting', reconnecting)

      // When:
      await sut.app.close()
      await sleep(RETRY_MS)

      // Then:
      expect(reconnecting).not.toHaveBeenCalled()
    })

  })

  describe('when the module config gives a prefix', () => {

    let sut: Booted

    let prefix: string

    beforeAll(async () => {
      prefix = `custom-${ faker.string.alphanumeric(8) }:`
      vi.stubEnv('REDIS_CONFIG_JSON', JSON.stringify({
        prefix,
        url: urlOf(),
      }))
      Config.reset()
      sut = await boot({ project: projectName() })
      await sut.created()
    })

    afterAll(async () => {
      await sut.app.close()
      vi.unstubAllEnvs()
      Config.reset()
    })

    it('should keep the keys of a module without a path under it', async () => {
      // Given:
      const value = faker.string.alpha(10)

      // When:
      await sut.app
        .get(RootHolder)
        .redisService
        .client
        .set('root', value)

      // Then:
      expect(await raw.get(`${ prefix }root`)).toBe(value)
    })

    it('should keep the keys of a module importing forFeature under it and the path', async () => {
      // Given:
      const value = faker.string.alpha(10)

      // When:
      await sut.app
        .get(ProductsHolder)
        .redisService
        .client
        .set('item', value)

      // Then:
      expect(await raw.get(`${ prefix }products:item`)).toBe(value)
    })

  })

  describe('when the module config gives an invalid prefix', () => {

    afterEach(() => {
      vi.unstubAllEnvs()
      Config.reset()
    })

    it.each(['', 'billing{', 'billing}'])('should stop the app with ValidationFailure for \'%s\'', async prefix => {
      // Given:
      vi.stubEnv('REDIS_CONFIG_JSON', JSON.stringify({
        prefix,
        url: urlOf(),
      }))
      Config.reset()

      // When:
      const booted = boot({ project: projectName() })

      // Then:
      await expect(booted).rejects.toBeInstanceOf(ValidationFailure)
    })

  })

  describe(RedisModule.forFeature.name, () => {

    it.each(['', 'a:b', 'a{b}', 'a b'])('should throw TypeFailure for the path \'%s\'', path => {
      expect(() => RedisModule.forFeature({ path })).toThrow(TypeFailure)
    })

  })

})

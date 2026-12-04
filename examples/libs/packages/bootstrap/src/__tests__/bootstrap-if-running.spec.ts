import { AppEnv } from '@examples/core'
import { faker } from '@faker-js/faker'
import {
  INestApplication,
  Injectable,
  Logger,
  Module,
} from '@nestjs/common'
import { FastifyAdapter } from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import { TsFoundation } from '@ts-foundation/core/lifecycle'
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  Mock,
  vi,
} from 'vitest'

import {
  Bootstrap,
  BOOTSTRAP_MANAGER,
  BootstrapManager,
  BootstrapModule,
  BootstrapSettings,
} from '..'

const settings: BootstrapSettings = {
  env: AppEnv.Dev,
  port: 0,
  project: 'some-project',
}

let body: Mock<() => Promise<string>>
let hooked: Mock<(result: string | undefined) => void>

@Injectable()
class Worker {

  @Bootstrap.IfRunning()
  async work (): Promise<string | undefined> {
    return body()
  }

}

@Injectable()
class WorkingHook {

  constructor (
    private readonly worker: Worker,
  ) {}

  @Bootstrap.OnRunning()
  async onRunning (): Promise<void> {
    hooked(await this.worker.work())
  }

}

@Module({ providers: [Worker, WorkingHook] })
class WorkingModule {}

describe('Bootstrap.IfRunning', () => {

  let sut: Worker

  let app: INestApplication
  let manager: BootstrapManager
  let closed: Promise<void> | undefined
  let value: string

  const close = async (): Promise<void> => {
    closed ??= app.close()

    await closed
  }

  beforeAll(() => {
    Logger.overrideLogger(false)
  })

  beforeEach(async () => {
    body = vi.fn()
    hooked = vi.fn()
    value = faker.string.alpha(10)
    closed = undefined
    body.mockResolvedValue(value)

    const moduleRef = await Test
      .createTestingModule({ imports: [BootstrapModule.forRoot(), WorkingModule] })
      .compile()

    app = moduleRef.createNestApplication(new FastifyAdapter())
    await app.init()
    manager = app.get<BootstrapManager>(BOOTSTRAP_MANAGER)
    sut = app.get(Worker)
  })

  afterEach(async () => {
    await close()
    vi.restoreAllMocks()
    TsFoundation.reset()
  })

  describe('happy path', () => {

    describe('when the app runs', () => {

      it('should run the method', async () => {
        // Given:
        await manager.created({ app, settings })
        await manager.running({ app, settings })

        // When:
        const result = await sut.work()

        // Then:
        expect(result).toBe(value)
      })

      it('should run the method called by an OnRunning hook', async () => {
        // When:
        await manager.running({ app, settings })

        // Then:
        expect(hooked).toHaveBeenCalledExactlyOnceWith(value)
      })

    })

  })

  describe('edge cases', () => {

    describe('when the app does not run yet', () => {

      it('should skip the call, resolving to undefined', async () => {
        // When:
        const result = await sut.work()

        // Then:
        expect(result).toBeUndefined()
        expect(body).not.toHaveBeenCalled()
      })

    })

    describe('when only the create hooks ran, as in the CLI', () => {

      it('should skip the call', async () => {
        // Given:
        await manager.created({ app, settings })

        // When:
        const result = await sut.work()

        // Then:
        expect(result).toBeUndefined()
        expect(body).not.toHaveBeenCalled()
      })

    })

    describe('when the app has shut down', () => {

      it('should skip the call', async () => {
        // Given:
        await manager.running({ app, settings })
        body.mockClear()
        await close()

        // When:
        const result = await sut.work()

        // Then:
        expect(result).toBeUndefined()
        expect(body).not.toHaveBeenCalled()
      })

    })

  })

})

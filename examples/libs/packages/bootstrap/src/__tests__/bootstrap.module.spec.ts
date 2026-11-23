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
import { OperationTimedOutIssue } from '@ts-foundation/core/exceptions'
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

import type { BootstrapHookArgs } from '..'
import {
  Bootstrap,
  BOOTSTRAP_MANAGER,
  BootstrapManager,
  BootstrapModule,
  BootstrapSettings,
  HOOK_TIMEOUT_MS,
} from '..'

type HookMock = Mock<(args: BootstrapHookArgs) => Promise<void>>

const ALIASED_HOOK = Symbol('aliased-hook')

const settings: BootstrapSettings = {
  env: AppEnv.Dev,
  port: 0,
  project: 'some-project',
}

let first: HookMock
let second: HookMock
let early: HookMock
let aliased: HookMock
let running: HookMock
let undecorated: HookMock

@Injectable()
class FirstHook {

  @Bootstrap.OnCreate()
  async onCreated (args: BootstrapHookArgs): Promise<void> {
    await first(args)
  }

}

@Injectable()
class SecondHook {

  @Bootstrap.OnCreate()
  onCreated (args: BootstrapHookArgs): void {
    void second(args)
  }

}

@Injectable()
class EarlyHook {

  @Bootstrap.OnCreate({ priority: -1 })
  async onCreated (args: BootstrapHookArgs): Promise<void> {
    await early(args)
  }

}

@Injectable()
class AliasedHook {

  @Bootstrap.OnCreate()
  async onCreated (args: BootstrapHookArgs): Promise<void> {
    await aliased(args)
  }

}

@Injectable()
class RunningHook {

  @Bootstrap.OnRunning()
  async onRunning (args: BootstrapHookArgs): Promise<void> {
    await running(args)
  }

}

@Injectable()
class UndecoratedHook {

  async onCreated (args: BootstrapHookArgs): Promise<void> {
    await undecorated(args)
  }

}

@Module({
  providers: [
    AliasedHook,
    FirstHook,
    RunningHook,
    SecondHook,
    UndecoratedHook,
    EarlyHook,
    {
      provide: ALIASED_HOOK,
      useExisting: AliasedHook,
    },
  ],
})
class HookedModule {}

describe(BootstrapModule, () => {

  let sut: BootstrapManager

  let app: INestApplication
  let error: Error
  let log: Mock

  beforeAll(() => {
    Logger.overrideLogger(false)
  })

  beforeEach(async () => {
    first = vi.fn()
    second = vi.fn()
    early = vi.fn()
    aliased = vi.fn()
    running = vi.fn()
    undecorated = vi.fn()
    log = vi.fn()
    error = new Error(faker.lorem.sentence())
    TsFoundation.setLogger({ logger: { log } })

    const moduleRef = await Test
      .createTestingModule({ imports: [BootstrapModule.forRoot(), HookedModule] })
      .compile()

    app = moduleRef.createNestApplication(new FastifyAdapter())
    await app.init()
    sut = app.get<BootstrapManager>(BOOTSTRAP_MANAGER)
  })

  afterEach(async () => {
    vi.useRealTimers()
    await app.close()
    vi.restoreAllMocks()
    TsFoundation.reset()
  })

  describe('happy path', () => {

    describe('when the app is created', () => {

      it('should run the OnCreate hooks of equal priority in the order of the providers', async () => {
        // When:
        await sut.created({ app, settings })

        // Then:
        expect(first.mock.invocationCallOrder[0]).toBeLessThan(second.mock.invocationCallOrder[0] ?? 0)
      })

      it('should run a hook of lower priority first, whatever its provider\'s place', async () => {
        // When:
        await sut.created({ app, settings })

        // Then:
        expect(early.mock.invocationCallOrder[0]).toBeLessThan(aliased.mock.invocationCallOrder[0] ?? 0)
      })

      it('should give each hook the app and the project', async () => {
        // When:
        await sut.created({ app, settings })

        // Then:
        expect(first).toHaveBeenCalledWith({
          app,
          project: expect.objectContaining({
            is_production: false,
            namespace: 'some-project-dev',
            project: 'some-project',
          }),
        })
      })

      it('should run an aliased provider\'s hook once', async () => {
        // When:
        await sut.created({ app, settings })

        // Then:
        expect(aliased).toHaveBeenCalledOnce()
      })

      it('should not run a method without the decorator', async () => {
        // When:
        await sut.created({ app, settings })

        // Then:
        expect(undecorated).not.toHaveBeenCalled()
      })

      it('should not run the OnRunning hooks', async () => {
        // When:
        await sut.created({ app, settings })

        // Then:
        expect(running).not.toHaveBeenCalled()
      })

    })

    describe('when a stage is called again', () => {

      it('should run each OnCreate hook once', async () => {
        // Given:
        await sut.created({ app, settings })

        // When:
        await sut.created({ app, settings })

        // Then:
        expect(first).toHaveBeenCalledOnce()
      })

      it('should run each OnRunning hook once', async () => {
        // Given:
        await sut.running({ app, settings })

        // When:
        await sut.running({ app, settings })

        // Then:
        expect(running).toHaveBeenCalledOnce()
      })

    })

    describe('when the app is running', () => {

      it('should run the OnRunning hooks with the app and the project', async () => {
        // When:
        await sut.running({ app, settings })

        // Then:
        expect(running).toHaveBeenCalledWith({
          app,
          project: expect.objectContaining({ namespace: 'some-project-dev' }),
        })
      })

      it('should not run the OnCreate hooks', async () => {
        // When:
        await sut.running({ app, settings })

        // Then:
        expect(first).not.toHaveBeenCalled()
      })

    })

    describe('when the module is asked for again', () => {

      it('should give the first module', () => {
        // Then:
        expect(BootstrapModule.forRoot()).toBe(BootstrapModule.forRoot())
      })

    })

  })

  describe('error paths', () => {

    describe('when an OnCreate hook throws', () => {

      it('should reject with its error', async () => {
        // Given:
        first.mockRejectedValue(error)

        // When:
        const call = sut.created({ app, settings })

        // Then:
        await expect(call).rejects.toBe(error)
      })

    })

    describe('when a failed stage is called again', () => {

      it('should run its hooks again', async () => {
        // Given:
        first.mockRejectedValueOnce(error)
        await sut.created({ app, settings }).catch(() => undefined)

        // When:
        await sut.created({ app, settings })

        // Then:
        expect(first).toHaveBeenCalledTimes(2)
      })

    })

    describe('when an OnCreate hook hangs', () => {

      it('should reject with OperationTimedOutIssue', async () => {
        // Given:
        vi.useFakeTimers()
        first.mockReturnValue(new Promise(() => undefined))

        const call = sut.created({ app, settings })
        const timedOut = expect(call).rejects.toBeInstanceOf(OperationTimedOutIssue)

        // When:
        await vi.advanceTimersByTimeAsync(HOOK_TIMEOUT_MS)

        // Then:
        await timedOut
      })

    })

    describe('when an OnRunning hook throws', () => {

      it('should resolve', async () => {
        // Given:
        running.mockRejectedValue(error)

        // When:
        const call = sut.running({ app, settings })

        // Then:
        await expect(call).resolves.toBeUndefined()
      })

      it('should report its error to the library\'s logger, naming the hook', async () => {
        // Given:
        running.mockRejectedValue(error)

        // When:
        await sut.running({ app, settings })

        // Then:
        expect(log).toHaveBeenCalledWith(expect.objectContaining({
          args: { hook: 'RunningHook.onRunning' },
          level: 'error',
          message: error.message,
        }))
      })

    })

    describe('when an OnRunning hook hangs', () => {

      it('should resolve once the hook times out', async () => {
        // Given:
        vi.useFakeTimers()
        running.mockReturnValue(new Promise(() => undefined))

        const call = sut.running({ app, settings })

        // When:
        await vi.advanceTimersByTimeAsync(HOOK_TIMEOUT_MS)

        // Then:
        await expect(call).resolves.toBeUndefined()
      })

    })

  })

})

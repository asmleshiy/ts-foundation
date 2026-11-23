import { AppEnv } from '@examples/core'
import { faker } from '@faker-js/faker'
import { INestApplication, Logger } from '@nestjs/common'
import { FastifyAdapter } from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import {
  BOOTSTRAP_MANAGER,
  BootstrapManager,
  BootstrapModule,
  BootstrapSettings,
} from '@packages/bootstrap'
import { ConfModule } from '@packages/conf'
import { Config } from '@ts-foundation/config'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import {
  DEBUG_SERVICE,
  DebugEntry,
  DebugLevel,
  DebugModule,
  DebugService,
} from '..'

const pinoMock = vi.hoisted(() => ({
  create: vi.fn(),
  debug: vi.fn(),
  error: vi.fn(),
  flush: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
}))

vi.mock('pino', async original => ({
  ...await original<typeof import('pino')>(),
  pino: (options: unknown) => {
    pinoMock.create(options)

    return pinoMock
  },
}))

const settingsOf = (env: AppEnv): BootstrapSettings => ({
  env,
  port: 0,
  project: 'some-project',
})

describe(DebugModule, () => {

  let sut: DebugService

  let app: INestApplication
  let entry: DebugEntry

  const start = async (env: AppEnv): Promise<void> => {
    await app
      .get<BootstrapManager>(BOOTSTRAP_MANAGER)
      .created({ app, settings: settingsOf(env) })
  }

  beforeEach(async () => {
    Object
      .values(pinoMock)
      .forEach(mock => mock.mockReset())
    entry = {
      args: { some: faker.lorem.word() },
      code: 'SOME_CODE',
      message: faker.lorem.sentence(),
      method: 'someMethod',
      sender: 'SomeSender',
      span_id: faker.string.hexadecimal({ length: 16 }),
      stack: 'Error: some\n    at someFunction (some-file.ts:1:1)',
      trace_id: faker.string.hexadecimal({ length: 32 }),
    }
    vi.stubEnv('DEBUG_LOG_LEVEL', DebugLevel.Warn)
    Config.reset()

    const moduleRef = await Test
      .createTestingModule({ imports: [ConfModule.forRoot(), BootstrapModule.forRoot(), DebugModule.forRoot()] })
      .compile()

    app = moduleRef.createNestApplication(new FastifyAdapter(), { bufferLogs: true })
    await app.init()
    sut = app.get<DebugService>(DEBUG_SERVICE)
  })

  afterEach(async () => {
    await app.close()
    vi.unstubAllEnvs()
    Config.reset()
    Logger.overrideLogger(false)
  })

  describe('happy path', () => {

    describe('when the app is created', () => {

      it('should set pino up from the project and DEBUG_LOG_LEVEL', async () => {
        // When:
        await start(AppEnv.Dev)

        // Then:
        expect(pinoMock.create).toHaveBeenLastCalledWith(expect.objectContaining({
          base: expect.objectContaining({ env: AppEnv.Dev, project: 'some-project' }),
          level: DebugLevel.Warn,
        }))
      })

      it('should make Nest\'s logger write through it', async () => {
        // Given:
        await start(AppEnv.Dev)

        // When:
        Logger.log('some log', 'SomeContext')

        // Then:
        expect(pinoMock.info).toHaveBeenCalledWith(expect.objectContaining({
          message: 'some log',
          sender: 'SomeContext',
        }))
      })

    })

    describe('when a record is written', () => {

      it.each(Object.values(DebugLevel))('should write %s at its level', async level => {
        // Given:
        await start(AppEnv.Dev)

        // When:
        sut[level](entry)

        // Then:
        expect(pinoMock[level]).toHaveBeenCalledOnce()
      })

      it('should write the fields in the order sender, method, code, message, args, stack, then the trace ids', async () => {
        // Given:
        await start(AppEnv.Dev)

        // When:
        sut.info(entry)

        // Then:
        expect(Object.keys(pinoMock.info.mock.calls[0]?.[0] ?? {})).toEqual([
          'sender',
          'method',
          'code',
          'message',
          'args',
          'stack',
          'span_id',
          'trace_id',
        ])
      })

      it.each([AppEnv.Local, AppEnv.Dev])('should keep the stack in %s', async env => {
        // Given:
        await start(env)

        // When:
        sut.error(entry)

        // Then:
        expect(pinoMock.error).toHaveBeenCalledWith(expect.objectContaining({ stack: entry.stack }))
      })

    })

    describe('when the app shuts down', () => {

      it('should flush pino', async () => {
        // Given:
        await start(AppEnv.Dev)

        // When:
        await app.close()

        // Then:
        expect(pinoMock.flush).toHaveBeenCalled()
      })

    })

  })

  describe('edge cases', () => {

    describe('when the app runs in production', () => {

      it('should leave the stack out', async () => {
        // Given:
        await start(AppEnv.Prod)

        // When:
        sut.error(entry)

        // Then:
        expect(pinoMock.error).toHaveBeenCalledWith(expect.objectContaining({ stack: undefined }))
      })

    })

  })

})

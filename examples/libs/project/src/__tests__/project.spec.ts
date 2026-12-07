import { createServer } from 'node:net'

import { faker } from '@faker-js/faker'
import {
  Controller,
  Get,
  INestApplication,
  Injectable,
  Logger,
  Module,
  OnModuleDestroy,
  Version,
} from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import type { BootstrapHookArgs } from '@packages/bootstrap'
import { Bootstrap } from '@packages/bootstrap'
import { Config } from '@ts-foundation/config'
import { Method } from '@ts-foundation/core/decorators'
import { TsFoundation } from '@ts-foundation/core/lifecycle'
import { Http, Resolve } from '@ts-foundation/core/operators'
import { Field } from '@ts-foundation/schema'
import request from 'supertest'
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  Mock,
  MockInstance,
  vi,
} from 'vitest'

import { Project, PROJECT_VERSION_HEADER } from '..'

const pinoLog = vi.hoisted(() => vi.fn())
const pinoCreate = vi.hoisted(() => vi.fn())

vi.mock('pino', async original => ({
  ...await original<typeof import('pino')>(),
  pino: () => {
    pinoCreate()

    return {
      debug: pinoLog,
      error: pinoLog,
      flush: vi.fn(),
      info: pinoLog,
      warn: pinoLog,
    }
  },
}))

const OTHER = 'SOME_PROJECT_KEY'

const reporting = TsFoundation.newScope({ name: 'reporting' })

class Reporter {

  @Method.TryCatch({
    logging: true,
    resolve: Resolve.asVoid,
  })
  fail (): void {
    throw new Error('some report')
  }

}

class ScopedReporter {

  @reporting.Method.TryCatch({
    logging: true,
    resolve: Resolve.asVoid,
  })
  fail (): void {
    throw new Error('some scoped report')
  }

}

class OtherConfig {

  @Field.String({ alias: OTHER })
  key: string

}

Config.register({ of: OtherConfig })

const sourceRead = vi.fn<() => string | undefined>()

class SourcedConfig {

  @Field.String({
    alias: 'SOME_SOURCED_KEY',
    optional: true,
  })
  key?: string

}

Config.register({
  of: SourcedConfig,
  source: new Proxy({}, { get: () => sourceRead() }),
})

@Controller('ping')
class PingController {

  @Get()
  ping (): string {
    return 'pong'
  }

  @Get()
  @Version('2')
  pingTwo (): string {
    return 'pong 2'
  }

}

let created: Mock<(listening: boolean) => void>
let running: Mock<(listening: boolean) => void>

type Served = {
  listening: boolean
}

@Injectable()
class ListeningProbe {

  @Bootstrap.OnCreate()
  onCreated ({ app }: BootstrapHookArgs<INestApplication>): void {
    const server: Served = app.getHttpServer()

    created(server.listening)
  }

  @Bootstrap.OnRunning()
  onRunning ({ app }: BootstrapHookArgs<INestApplication>): void {
    const server: Served = app.getHttpServer()

    running(server.listening)
  }

}

let holding: Promise<void> | undefined
let destroying: Mock<() => void>

@Injectable()
class ShutdownProbe implements OnModuleDestroy {

  async onModuleDestroy (): Promise<void> {
    destroying()
    await holding
  }

}

@Module({
  controllers: [PingController],
  providers: [ListeningProbe, ShutdownProbe],
})
class PingModule {}

const freePort = (): Promise<number> => new Promise((resolve, reject) => {
  const server = createServer()

  server.once('error', reject)
  server.listen(0, () => {
    const address = server.address()

    server.close(() => resolve(typeof address === 'object' && address ? address.port : 0))
  })
})

const stubProject = (port: number): void => {
  vi.stubEnv('PROJECT_NAME', 'some-project')
  vi.stubEnv('PROJECT_ENV', 'dev')
  vi.stubEnv('PROJECT_PORT', String(port))
}

describe('Project.bootstrap', () => {

  let sut: INestApplication | undefined

  beforeAll(() => {
    Logger.overrideLogger(false)
  })

  beforeEach(() => {
    created = vi.fn()
    running = vi.fn()
    destroying = vi.fn()
    holding = undefined
    pinoLog.mockReset()
    pinoCreate.mockReset()
    sourceRead.mockReset()
    sut = undefined
    vi.stubEnv(OTHER, 'some-key')
    Config.reset()
  })

  afterEach(async () => {
    await sut?.close()
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    Config.reset()
    TsFoundation.reset()
    reporting.reset()
  })

  describe('happy path', () => {

    describe('when the config is valid', () => {

      it('should serve the module', async () => {
        // Given:
        stubProject(0)

        // When:
        sut = await Project.bootstrap({ module: PingModule })

        // Then:
        const response = await request(await sut.getUrl()).get('/ping')

        expect(response.body.data).toBe('pong')
      })

      it('should listen on PROJECT_PORT', async () => {
        // Given:
        const port = await freePort()

        stubProject(port)

        // When:
        sut = await Project.bootstrap({ module: PingModule })

        // Then:
        expect(new URL(await sut.getUrl()).port).toBe(String(port))
      })

      it('should run the OnCreate hooks before it listens', async () => {
        // Given:
        stubProject(0)

        // When:
        sut = await Project.bootstrap({ module: PingModule })

        // Then:
        expect(created).toHaveBeenCalledExactlyOnceWith(false)
      })

      it('should run the OnRunning hooks once it listens', async () => {
        // Given:
        stubProject(0)

        // When:
        sut = await Project.bootstrap({ module: PingModule })

        // Then:
        expect(running).toHaveBeenCalledExactlyOnceWith(true)
      })

      it('should log the project, its environment and its URL with the environment\'s info', async () => {
        // Given:
        stubProject(0)

        // When:
        sut = await Project.bootstrap({ module: PingModule })

        // Then:
        expect(pinoLog).toHaveBeenCalledWith(expect.objectContaining({
          args: {
            missings: expect.any(Array),
            state: expect.any(String),
            version: 'v0.0.0',
          },
          message: `some-project (dev) listening on ${ await sut.getUrl() }`,
          sender: 'Project',
        }))
      })

    })

    describe('when the app is set up', () => {

      it('should close on the process\'s termination signals', async () => {
        // Given:
        const before = process.listenerCount('SIGTERM')

        stubProject(0)

        // When:
        sut = await Project.bootstrap({ module: PingModule })

        // Then:
        expect(process.listenerCount('SIGTERM')).toBeGreaterThan(before)
      })

      it('should send the security headers', async () => {
        // Given:
        stubProject(0)
        sut = await Project.bootstrap({ module: PingModule })

        // When:
        const response = await request(await sut.getUrl()).get('/ping')

        // Then:
        expect(response.headers['x-content-type-options']).toBe('nosniff')
      })

      it('should answer /favicon.ico with 204, so a browser\'s request is no 404', async () => {
        // Given:
        stubProject(0)
        sut = await Project.bootstrap({ module: PingModule })

        // When:
        const response = await request(await sut.getUrl()).get('/favicon.ico')

        // Then:
        expect(response.status).toBe(204)
        expect(response.text).toBe('')
      })

      it('should route by the version header', async () => {
        // Given:
        stubProject(0)
        sut = await Project.bootstrap({ module: PingModule })

        // When:
        const response = await request(await sut.getUrl())
          .get('/ping')
          .set(PROJECT_VERSION_HEADER, '2')

        // Then:
        expect(response.body.data).toBe('pong 2')
      })

      it('should report the library\'s logs through pino', async () => {
        // Given:
        stubProject(0)
        sut = await Project.bootstrap({ module: PingModule })

        // When:
        new Reporter().fail()

        // Then:
        expect(pinoLog).toHaveBeenCalledWith(expect.objectContaining({
          message: 'some report',
          method: 'fail',
          sender: 'Reporter',
        }))
      })

      it('should report the logs of a scope it is handed through pino, over the scope\'s own logger', async () => {
        // Given:
        reporting.setLogger({ logger: null })
        stubProject(0)
        sut = await Project.bootstrap({
          module: PingModule,
          scopes: [reporting],
        })

        // When:
        new ScopedReporter().fail()

        // Then:
        expect(pinoLog).toHaveBeenCalledWith(expect.objectContaining({
          message: 'some scoped report',
          sender: 'ScopedReporter',
        }))
      })

      it('should give a scope it is handed the HTTP transformer', async () => {
        // Given:
        reporting.setTransformers({ transformers: [] })
        stubProject(0)

        // When:
        sut = await Project.bootstrap({
          module: PingModule,
          scopes: [reporting],
        })

        // Then:
        expect(reporting.transformers).toEqual([Http.issueOf])
      })

    })

  })

  describe('edge cases', () => {

    describe('when the app is shutting down', () => {

      it('should answer 503 to a new request before modules close their connections', async () => {
        // Given:
        let release: () => void = () => undefined

        holding = new Promise(resolve => {
          release = resolve
        })
        stubProject(0)
        sut = await Project.bootstrap({ module: PingModule })

        const url = await sut.getUrl()
        const closing = sut.close()

        await vi.waitFor(() => expect(destroying).toHaveBeenCalled())

        // When:
        const response = await request(url).get('/ping')

        // Then:
        expect(response.status).toBe(503)

        release()
        await closing
        sut = undefined
      })

    })

  })

  describe('error paths', () => {

    describe('when the config is invalid', () => {

      let exited: Error
      let exit: MockInstance<typeof process.exit>
      let written: MockInstance<typeof process.stderr.write>

      beforeEach(() => {
        exited = new Error('exited')
        exit = vi.spyOn(process, 'exit').mockImplementation((): never => {
          throw exited
        })
        written = vi.spyOn(process.stderr, 'write').mockReturnValue(true)
      })

      it('should exit with code 1', async () => {
        // Given:
        stubProject(0)
        vi.stubEnv('PROJECT_NAME', undefined)

        // When:
        await Project.bootstrap({ module: PingModule }).catch(() => undefined)

        // Then:
        expect(exit).toHaveBeenCalledExactlyOnceWith(1)
      })

      it('should list every invalid variable on stderr', async () => {
        // Given:
        stubProject(0)
        vi.stubEnv('PROJECT_NAME', undefined)
        vi.stubEnv(OTHER, undefined)

        // When:
        await Project.bootstrap({ module: PingModule }).catch(() => undefined)

        // Then:
        expect(written).toHaveBeenCalledExactlyOnceWith([
          'Invalid configuration:',
          '  PROJECT_NAME      Required',
          `  ${ OTHER }  Required`,
        ].join('\n') + '\n')
      })

      it('should rethrow a failure of the check other than invalid variables, without exiting', async () => {
        // Given:
        const error = new Error(faker.lorem.sentence())

        sourceRead.mockImplementation(() => {
          throw error
        })
        stubProject(0)

        // When:
        const call = Project.bootstrap({ module: PingModule })

        // Then:
        await expect(call).rejects.toBe(error)
        expect(exit).not.toHaveBeenCalled()
      })

      it('should not start Nest', async () => {
        // Given:
        const create = vi.spyOn(NestFactory, 'create')

        stubProject(0)
        vi.stubEnv('PROJECT_ENV', undefined)

        // When:
        await Project.bootstrap({ module: PingModule }).catch(() => undefined)

        // Then:
        expect(create).not.toHaveBeenCalled()
      })

    })

    describe('when an OnCreate hook fails', () => {

      it('should reject with its error', async () => {
        // Given:
        const error = new Error(faker.lorem.sentence())

        created.mockImplementation(() => {
          throw error
        })
        stubProject(0)

        // When:
        const call = Project.bootstrap({ module: PingModule })

        // Then:
        await expect(call).rejects.toBe(error)
      })

      it('should write the logs Nest buffered when logging fails to set up', async () => {
        // Given:
        const flush = vi.spyOn(Logger, 'flush')

        pinoCreate
          .mockImplementationOnce(() => undefined)
          .mockImplementationOnce(() => {
            throw new Error(faker.lorem.sentence())
          })
        stubProject(0)

        // When:
        await Project.bootstrap({ module: PingModule }).catch(() => undefined)

        // Then:
        expect(flush).toHaveBeenCalledOnce()
      })

      it('should close the app', async () => {
        // Given:
        const dispose = vi.spyOn(TsFoundation, 'dispose')

        created.mockImplementation(() => {
          throw new Error(faker.lorem.sentence())
        })
        stubProject(0)

        // When:
        await Project.bootstrap({ module: PingModule }).catch(() => undefined)

        // Then:
        expect(dispose).toHaveBeenCalledOnce()
      })

    })

  })

})

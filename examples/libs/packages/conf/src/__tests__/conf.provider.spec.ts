import {
  mkdtemp,
  readFile,
  rm,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { AppEnv } from '@examples/core'
import { INestApplication, Logger } from '@nestjs/common'
import { FastifyAdapter } from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import {
  BOOTSTRAP_MANAGER,
  BootstrapManager,
  BootstrapModule,
} from '@packages/bootstrap'
import { Config } from '@ts-foundation/config'
import { TsFoundation } from '@ts-foundation/core/lifecycle'
import { Field } from '@ts-foundation/schema'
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

import { ConfModule, ConfRegister } from '..'

class SomeConfig {

  @Field.String({ alias: 'SOME_DOCUMENTED_KEY' })
  key: string

}

const someConfig = ConfRegister.fromClass({
  of: SomeConfig,
  token: Symbol('some-config'),
})

describe('ConfProvider', () => {

  let app: INestApplication
  let dir: string
  let log: Mock

  const run = async (env: AppEnv): Promise<void> => {
    await app
      .get<BootstrapManager>(BOOTSTRAP_MANAGER)
      .running({
        app,
        settings: {
          env,
          port: 0,
          project: 'some-project',
        },
      })
  }

  beforeAll(() => {
    Logger.overrideLogger(false)
  })

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'envars-'))
    log = vi.fn()
    vi.spyOn(process, 'cwd').mockReturnValue(dir)
    vi.stubEnv('SOME_DOCUMENTED_KEY', 'some-value')
    TsFoundation.setLogger({ logger: { log } })
    Config.reset()

    const moduleRef = await Test
      .createTestingModule({ imports: [ConfModule.forRoot({ configs: [someConfig] }), BootstrapModule.forRoot()] })
      .compile()

    app = moduleRef.createNestApplication(new FastifyAdapter())
    await app.init()
  })

  afterEach(async () => {
    await app.close()
    await rm(dir, { force: true, recursive: true })
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    Config.reset()
    TsFoundation.reset()
  })

  describe('when the app runs in the local environment', () => {

    it('should write the variables of the registered configs to envars.md', async () => {
      // When:
      await run(AppEnv.Local)

      // Then:
      await expect(readFile(join(dir, 'envars.md'), 'utf8')).resolves.toBe(Config.markdown())
    })

  })

  describe('when the app runs in another environment', () => {

    it.each([AppEnv.Dev, AppEnv.Prod])('should not write envars.md in %s', async env => {
      // When:
      await run(env)

      // Then:
      await expect(readFile(join(dir, 'envars.md'), 'utf8')).rejects.toThrow()
    })

  })

  describe('when envars.md cannot be written', () => {

    it('should report the failure as its own and resolve', async () => {
      // Given:
      vi.spyOn(process, 'cwd').mockReturnValue(join(dir, 'missing'))

      // When:
      const call = run(AppEnv.Local)

      // Then:
      await expect(call).resolves.toBeUndefined()
      expect(log).toHaveBeenCalledWith(expect.objectContaining({
        level: 'error',
        method: 'onRunning',
        sender: 'ConfProvider',
      }))
    })

  })

})

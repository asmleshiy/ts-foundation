import { createHash } from 'node:crypto'

import { faker } from '@faker-js/faker'
import { Module } from '@nestjs/common'
import { Test, TestingModule } from '@nestjs/testing'
import { Config } from '@ts-foundation/config'
import { Field } from '@ts-foundation/schema'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import {
  CONF_MANAGER,
  CONF_SERVICE,
  ConfManager,
  ConfModule,
  ConfRegister,
  ConfService,
} from '..'

const ROOT_CONFIG = Symbol('root-config')
const FEATURE_CONFIG = Symbol('feature-config')
const SHAPED_CONFIG = Symbol('shaped-config')
const UNKNOWN_CONFIG = Symbol('unknown-config')

class RootConfig {

  @Field.String({ alias: 'SOME_ROOT_KEY' })
  key: string

  @Field.String({
    alias: 'SOME_OPTIONAL_KEY',
    optional: true,
  })
  optional?: string

  @Field.String({
    alias: 'SOME_DEFAULTED_KEY',
    default: 'some-default',
  })
  defaulted: string

}

class FeatureConfig {

  @Field.Int({ alias: 'SOME_FEATURE_COUNT' })
  count: number

}

const rootConfig = ConfRegister.fromClass({
  of: RootConfig,
  token: ROOT_CONFIG,
})

const featureConfig = ConfRegister.fromClass({
  of: FeatureConfig,
  token: FEATURE_CONFIG,
})

const shapedConfig = ConfRegister.fromClass({
  of: FeatureConfig,
  token: SHAPED_CONFIG,
  transform: ({ count }) => ({ doubled: count * 2 }),
})

@Module({ imports: [ConfModule.forFeature({ configs: [featureConfig, shapedConfig] })] })
class FeatureModule {}

describe(ConfModule, () => {

  let sut: TestingModule

  let key: string
  let count: number

  beforeEach(async () => {
    key = faker.lorem.word()
    count = faker.number.int({ max: 1_000 })
    vi.stubEnv('SOME_ROOT_KEY', key)
    vi.stubEnv('SOME_FEATURE_COUNT', String(count))
    vi.stubEnv('SOME_OPTIONAL_KEY', undefined)
    vi.stubEnv('SOME_DEFAULTED_KEY', undefined)
    Config.reset()

    sut = await Test
      .createTestingModule({ imports: [ConfModule.forRoot({ configs: [rootConfig] }), FeatureModule] })
      .compile()
  })

  afterEach(async () => {
    await sut.close()
    vi.unstubAllEnvs()
    Config.reset()
  })

  describe('happy path', () => {

    describe('when a config is read with CONF_SERVICE', () => {

      it('should give a config loaded by forRoot', () => {
        // When:
        const config = sut
          .get<ConfService>(CONF_SERVICE)
          .get<RootConfig>(ROOT_CONFIG)

        // Then:
        expect(config).toEqual(expect.objectContaining({ key }))
      })

      it('should give a config loaded by forFeature', () => {
        // When:
        const config = sut
          .get<ConfService>(CONF_SERVICE)
          .get<FeatureConfig>(FEATURE_CONFIG)

        // Then:
        expect(config).toEqual(expect.objectContaining({ count }))
      })

      it('should give a config reshaped by its transform', () => {
        // When:
        const config = sut
          .get<ConfService>(CONF_SERVICE)
          .get<object>(SHAPED_CONFIG)

        // Then:
        expect(config).toEqual({ doubled: count * 2 })
      })

    })

    describe('when a config class is registered', () => {

      it('should be covered by the library\'s Config', () => {
        // When:
        const keys = Config
          .variables()
          .map(variable => variable.key)

        // Then:
        expect(keys).toEqual(expect.arrayContaining(['SOME_FEATURE_COUNT', 'SOME_OPTIONAL_KEY', 'SOME_ROOT_KEY']))
      })

    })

    describe('when the environment is described with CONF_MANAGER', () => {

      it('should list the variables the registered configs read', () => {
        // When:
        const { envs } = sut
          .get<ConfManager>(CONF_MANAGER)
          .envInfo()

        // Then:
        expect(envs).toEqual(['SOME_DEFAULTED_KEY', 'SOME_FEATURE_COUNT', 'SOME_OPTIONAL_KEY', 'SOME_ROOT_KEY'])
      })

      it('should list the variables not set that have no default', () => {
        // When:
        const { missings } = sut
          .get<ConfManager>(CONF_MANAGER)
          .envInfo()

        // Then:
        expect(missings).toEqual(['SOME_OPTIONAL_KEY'])
      })

      it('should hash the values into the state', () => {
        // Given:
        const expected = createHash('md5')
          .update([String(count), key].join(''))
          .digest('hex')

        // When:
        const { state } = sut
          .get<ConfManager>(CONF_MANAGER)
          .envInfo()

        // Then:
        expect(state).toBe(expected)
      })

    })

    describe('when forRoot is called again', () => {

      it('should give the first module', () => {
        // Then:
        expect(ConfModule.forRoot()).toBe(ConfModule.forRoot({ configs: [featureConfig] }))
      })

    })

  })

  describe('error paths', () => {

    describe('when a token nothing registered is read', () => {

      it('should throw', () => {
        // When:
        const read = (): unknown => sut
          .get<ConfService>(CONF_SERVICE)
          .get(UNKNOWN_CONFIG)

        // Then:
        expect(read).toThrow()
      })

    })

  })

})

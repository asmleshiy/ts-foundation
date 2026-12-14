import { faker } from '@faker-js/faker'
import { TypeFailure, ValidationFailure } from '@ts-foundation/core/exceptions'
import { TsFoundation } from '@ts-foundation/core/lifecycle'
import { Field, FieldAlias } from '@ts-foundation/schema'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import { Config } from '..'
import { registrations } from '../lib/config'

class DbConfig {

  @Field.String({ alias: 'DB_HOST' })
  host: string

  @Field.Int({
    alias: 'DB_PORT',
    default: 5432,
  })
  port: number

}

class SmtpConfig {

  @Field.String({ alias: 'SMTP_HOST' })
  host: string

  @Field.Int({
    alias: 'SMTP_PORT',
    default: 587,
  })
  port: number

}

class Settings {

  @Field.String()
  theme: string

}

class AppConfig {

  @Field.Int({ alias: 'PORT' })
  port: number

  @Field.Boolean({
    alias: 'DEBUG',
    optional: true,
  })
  debug?: boolean

  @Field.Object({ of: DbConfig })
  db: DbConfig

  @Field.Object({
    of: SmtpConfig,
    optional: true,
  })
  smtp?: SmtpConfig

  @Field.Json({
    alias: 'SETTINGS',
    optional: true,
    of: Settings,
  })
  settings?: Settings

}

describe('Config', () => {

  let host: string

  beforeEach(() => {
    host = faker.internet.domainName()
  })

  afterEach(() => {
    registrations().clear()
    vi.unstubAllEnvs()
  })

  describe('happy path', () => {

    describe('when a config is read', () => {

      it('should convert its variables and nest its groups', () => {
        // Given:
        const sut = Config.register({
          of: AppConfig,
          source: {
            DB_HOST: host,
            DEBUG: 'true',
            PORT: '8080',
          },
        })

        // When:
        const result = sut.get()

        // Then:
        expect(result).toBeInstanceOf(AppConfig)
        expect(result).toEqual({
          db: {
            host,
            port: 5432,
          },
          debug: true,
          port: 8080,
        })
        expect(result.db).toBeInstanceOf(DbConfig)
      })

      it('should read process.env as it is on the first read', () => {
        // Given:
        const sut = Config.register({ of: DbConfig })

        vi.stubEnv('DB_HOST', host)

        // When:
        const result = sut.get()

        // Then:
        expect(result.host).toBe(host)
      })

      it('should keep what it read until reset', () => {
        // Given:
        const source: Record<string, string> = { DB_HOST: host }
        const sut = Config.register({
          of: DbConfig,
          source,
        })
        const first = sut.get()

        source.DB_HOST = faker.internet.domainName()

        // When:
        const kept = sut.get()

        Config.reset()

        const read = sut.get()

        // Then:
        expect(kept).toBe(first)
        expect(read.host).toBe(source.DB_HOST)
      })

      it('should give the class it reads', () => {
        expect(Config.register({ of: DbConfig }).of).toBe(DbConfig)
      })

    })

    describe('when an optional group is read', () => {

      it('should leave it out when none of its variables is set', () => {
        expect(Config.register({
          of: AppConfig,
          source: {
            DB_HOST: host,
            PORT: '1',
          },
        }).get()).not.toHaveProperty('smtp')
      })

      it('should read it once one of its variables is set', () => {
        expect(Config.register({
          of: AppConfig,
          source: {
            DB_HOST: host,
            PORT: '1',
            SMTP_HOST: host,
          },
        }).get().smtp).toEqual({
          host,
          port: 587,
        })
      })

      it('should require its variables once one of them is set', () => {
        expect(() => Config.register({
          of: AppConfig,
          source: {
            DB_HOST: host,
            PORT: '1',
            SMTP_PORT: '25',
          },
        }).get()).toThrow(expect.objectContaining({ args: { issues: [expect.objectContaining({ path: 'SMTP_HOST' })] } }))
      })

    })

    describe('when an optional group holds a group', () => {

      it('should read it once a variable of the inner group is set', () => {
        // Given:
        class Storage {

          @Field.Object({ of: DbConfig })
          db: DbConfig

        }

        class Holder {

          @Field.Object({
            of: Storage,
            optional: true,
          })
          storage?: Storage

        }

        // When:
        const result = Config.register({
          of: Holder,
          source: { DB_HOST: host },
        }).get()

        // Then:
        expect(result.storage?.db.host).toBe(host)
      })

    })

    describe('when two classes read one variable', () => {

      it('should give it to both', () => {
        // Given:
        class Reader {

          @Field.String({ alias: 'DB_HOST' })
          host: string

          @Field.Object({ of: DbConfig })
          db: DbConfig

        }

        // When:
        const result = Config.register({
          of: Reader,
          source: { DB_HOST: host },
        }).get()

        // Then:
        expect(result.host).toBe(host)
        expect(result.db.host).toBe(host)
      })

    })

    describe('when every registered config is checked', () => {

      it('should pass when they all read well', () => {
        // Given:
        Config.register({
          of: DbConfig,
          source: { DB_HOST: host },
        })

        // When:
        const call = (): void => Config.check()

        // Then:
        expect(call).not.toThrow()
      })

      it('should report the issues of every config at once, by variable', () => {
        // Given:
        Config.register({
          of: DbConfig,
          source: { DB_PORT: 'many' },
        })
        Config.register({
          of: SmtpConfig,
          source: {},
        })

        // When:
        const call = (): void => Config.check()

        // Then:
        expect(call).toThrow(ValidationFailure)
        expect(call).toThrow(expect.objectContaining({
          args: {
            issues: [
              expect.objectContaining({ path: 'DB_HOST' }),
              expect.objectContaining({ path: 'DB_PORT' }),
              expect.objectContaining({ path: 'SMTP_HOST' }),
            ],
          },
          message: expect.stringMatching(/^Invalid configuration: DB_HOST: Required; DB_PORT: .+; SMTP_HOST: Required$/),
          method: 'check',
          sender: 'Config',
        }))
      })

      it('should check the configs of every scope', () => {
        // Given:
        Config.register({
          of: DbConfig,
          scope: TsFoundation.newScope({ name: faker.string.alpha(8) }),
          source: {},
        })

        // When:
        const call = (): void => Config.check()

        // Then:
        expect(call).toThrow(ValidationFailure)
      })

      it('should keep a config already read', () => {
        // Given:
        const source: Record<string, string | undefined> = { DB_HOST: host }

        Config
          .register({
            of: DbConfig,
            source,
          })
          .get()
        source.DB_HOST = undefined

        // When:
        const call = (): void => Config.check()

        // Then:
        expect(call).not.toThrow()
      })

      it('should check only the configs of a scope', () => {
        // Given:
        const scope = TsFoundation.newScope({ name: faker.string.alpha(8) })

        Config.register({
          of: DbConfig,
          source: {},
        })
        Config.register({
          of: DbConfig,
          scope,
          source: { DB_HOST: host },
        })

        // When:
        const call = (): void => Config.check({ scope })

        // Then:
        expect(call).not.toThrow()
      })

      it('should reset only the configs of a scope', () => {
        // Given:
        const scope = TsFoundation.newScope({ name: faker.string.alpha(8) })
        const source: Record<string, string> = { DB_HOST: host }
        const global = Config.register({
          of: DbConfig,
          source,
        })
        const scoped = Config.register({
          of: DbConfig,
          scope,
          source,
        })
        const kept = global.get()

        scoped.get()
        source.DB_HOST = faker.internet.domainName()

        // When:
        Config.reset({ scope })

        // Then:
        expect(global.get()).toBe(kept)
        expect(scoped.get().host).toBe(source.DB_HOST)
      })

    })

  })

  describe('error paths', () => {

    describe('when a config reads badly', () => {

      it('should throw ValidationFailure from get, its issues by variable', () => {
        expect(() => Config.register({
          of: AppConfig,
          source: {
            PORT: 'eighty',
            SETTINGS: '{"theme":1}',
          },
        }).get()).toThrow(expect.objectContaining({
          args: {
            issues: [
              expect.objectContaining({ path: 'PORT' }),
              expect.objectContaining({ path: 'DB_HOST' }),
              expect.objectContaining({ path: 'SETTINGS.theme' }),
            ],
          },
          method: 'get',
        }))
      })

    })

    describe('when a config class breaks the rules', () => {

      it.each<[string, () => unknown]>([
        ['a value field without an alias', () => {
          class Bad {

            @Field.String()
            host: string

          }

          return Config.register({ of: Bad })
        }],
        ['an empty alias', () => {
          class Bad {

            @Field.String({ alias: '' })
            host: string

          }

          return Config.register({ of: Bad })
        }],
        ['a variable read twice in one class', () => {
          class Bad {

            @Field.String({ alias: 'HOST' })
            host: string

            @Field.String({ alias: 'HOST' })
            name: string

          }

          return Config.register({ of: Bad })
        }],
        ['a group with an alias', () => {
          class Bad {

            @Field.Object({
              alias: 'DB',
              of: DbConfig,
            })
            db: DbConfig

          }

          return Config.register({ of: Bad })
        }],
        ['a class holding itself', () => {
          class Bad {

            @Field.Object({ of: Bad })
            self: Bad

          }

          return Config.register({ of: Bad })
        }],
        ['an of that is no class', () => Reflect.apply(Config.register, undefined, [{ of: 'DbConfig' }])],
        ['a source that is no object', () => Reflect.apply(Config.register, undefined, [{
          of: DbConfig,
          source: 'DB_HOST=x',
        }])],
        ['a scope that is no scope in register', () => Reflect.apply(Config.register, undefined, [{
          of: DbConfig,
          scope: { name: 'billing' },
        }])],
        ['a scope that is no scope in check', () => Reflect.apply(Config.check, undefined, [{ scope: 'billing' }])],
        ['a scope that is no scope in reset', () => Reflect.apply(Config.reset, undefined, [{ scope: 'billing' }])],
      ])('should throw TypeFailure for %s', (_case, call) => {
        expect(call).toThrow(TypeFailure)
      })

    })

    describe('when a config class misnames its variables', () => {

      it('should throw TypeFailure naming every misnamed variable of the class', () => {
        // Given:
        class Misnamed {

          @Field.String({ alias: 'some-key' })
          dashed: string

          @Field.String({ alias: 'SOME_camelKey' })
          camel: string

          @Field.String({ alias: 'SOME_GOOD_KEY' })
          good: string

        }

        // When:
        const register = (): unknown => Config.register({ of: Misnamed })

        // Then:
        expect(register).toThrow(new TypeFailure({
          message: 'Config.register: Misnamed must name its variables in upper snake case: some-key, SOME_camelKey',
        }))
      })

      it('should throw TypeFailure for a misnamed variable of a group', () => {
        // Given:
        class Inner {

          @Field.String({ alias: 'inner_key' })
          key: string

        }

        class Outer {

          @Field.Object({ of: Inner })
          inner: Inner

        }

        // When:
        const register = (): unknown => Config.register({ of: Outer })

        // Then:
        expect(register).toThrow('Config.register: Inner must name its variables in upper snake case: inner_key')
      })

      it('should report an empty alias as a missing one', () => {
        // Given:
        class Unnamed {

          @Field.String({ alias: '' })
          key: string

        }

        // Then:
        expect(() => Config.register({ of: Unnamed })).toThrow('Config.register: Unnamed.key needs an alias, the variable it reads')
      })

      it('should report a group\'s alias as one a group does not take', () => {
        // Given:
        class Grouped {

          @Field.Object({
            alias: 'db',
            of: DbConfig,
          })
          db: DbConfig

        }

        // Then:
        expect(() => Config.register({ of: Grouped })).toThrow('Config.register: the group Grouped.db takes no alias')
      })

      it.each([
        'some_key',
        'Some_Key',
        'SOME-KEY',
        'SOME__KEY',
        '_SOME_KEY',
        'SOME_KEY_',
        '1_SOME_KEY',
        'SOME KEY',
      ])('should throw TypeFailure for %s', alias => {
        // Given:
        class Misnamed {

          @Field.String({ alias })
          key: string

        }

        // Then:
        expect(() => Config.register({ of: Misnamed })).toThrow(TypeFailure)
      })

      it('should read the variable FieldAlias.UpperSnakeCase names from the property', () => {
        // Given:
        class Named {

          @Field.String({ alias: FieldAlias.UpperSnakeCase })
          db_host: string

        }

        // When:
        const config = Config
          .register({
            of: Named,
            source: { DB_HOST: 'db' },
          })
          .get()

        // Then:
        expect(config.db_host).toBe('db')
      })

      it('should throw TypeFailure for a FieldAlias rule on a group', () => {
        // Given:
        class Grouped {

          @Field.Object({
            alias: FieldAlias.CamelCase,
            of: DbConfig,
          })
          db_config: DbConfig

        }

        // Then:
        expect(() => Config.register({ of: Grouped })).toThrow('Config.register: the group Grouped.db_config takes no alias')
      })

      it.each([
        'A',
        'DB_HOST',
        'S3_BUCKET',
        'HTTP2_PORT',
        'V1',
      ])('should register %s', alias => {
        // Given:
        class WellNamed {

          @Field.String({ alias })
          key: string

        }

        // Then:
        expect(() => Config.register({ of: WellNamed })).not.toThrow()
      })

    })

  })

})

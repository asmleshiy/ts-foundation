import { faker } from '@faker-js/faker'
import { TypeFailure } from '@ts-foundation/core/exceptions'
import { TsFoundation } from '@ts-foundation/core/lifecycle'
import { Field, FieldDecorator } from '@ts-foundation/schema'
import { parse } from 'dotenv'
import {
  afterEach,
  describe,
  expect,
  it,
} from 'vitest'
import { z } from 'zod'

import { Config } from '..'
import { registrations } from '../lib/config'

class DbConfig {

  @Field.String({
    alias: 'DB_HOST',
    description: 'Database host',
    example: 'db.local',
  })
  host: string

  @Field.Int({
    alias: 'DB_PORT',
    default: 5432,
  })
  port: number

  @Field.String({
    alias: 'DB_PASSWORD',
    default: 'hunter2',
    secret: true,
  })
  password: string

}

class SmtpConfig {

  @Field.String({ alias: 'SMTP_HOST' })
  host: string

  @Field.Int({
    alias: 'SMTP_PORT',
    default: 25,
  })
  port: number

}

class AppConfig {

  @Field.Object({ of: DbConfig })
  db: DbConfig

  @Field.Object({
    of: SmtpConfig,
    optional: true,
  })
  smtp?: SmtpConfig

}

/**
 * @description The variable a config of one field, `field` reading `VALUE`, gives.
 */
const exampleOf = (field: FieldDecorator<any>): string => {
  class Holder {

    value?: unknown

  }

  field(Holder.prototype, 'value')
  Config.register({
    of: Holder,
    scope: TsFoundation.newScope({ name: faker.string.alpha(8) }),
  })

  return Config.variables()[0]?.example ?? ''
}

const typeOf = (field: FieldDecorator<any>): string => {
  class Holder {

    value?: unknown

  }

  field(Holder.prototype, 'value')
  Config.register({ of: Holder })

  return Config.variables()[0]?.type ?? ''
}

describe('the variables of the registered configs', () => {

  afterEach(() => {
    registrations().clear()
  })

  describe('Config.variables', () => {

    it('should list each variable once, sorted, as its fields describe it', () => {
      // Given:
      Config.register({ of: AppConfig })

      // When:
      const result = Config.variables()

      // Then:
      expect(result).toStrictEqual([
        {
          conflict: false,
          description: 'Database host',
          example: 'db.local',
          key: 'DB_HOST',
          readers: [{
            config: 'AppConfig',
            field: 'db.host',
            required: true,
            type: 'string',
          }],
          required: true,
          secret: false,
          type: 'string',
        },
        {
          conflict: false,
          example: '<secret>',
          key: 'DB_PASSWORD',
          readers: [{
            config: 'AppConfig',
            field: 'db.password',
            required: false,
            type: 'string',
          }],
          required: false,
          secret: true,
          type: 'string',
        },
        {
          conflict: false,
          default: '5432',
          example: '5432',
          key: 'DB_PORT',
          readers: [{
            config: 'AppConfig',
            field: 'db.port',
            required: false,
            type: 'integer',
          }],
          required: false,
          secret: false,
          type: 'integer',
        },
        {
          conflict: false,
          example: 'example',
          group: 'AppConfig.smtp',
          key: 'SMTP_HOST',
          readers: [{
            config: 'AppConfig',
            field: 'smtp.host',
            required: true,
            type: 'string',
            with: ['SMTP_HOST', 'SMTP_PORT'],
          }],
          required: true,
          secret: false,
          type: 'string',
          with: ['SMTP_HOST', 'SMTP_PORT'],
        },
        {
          conflict: false,
          default: '25',
          example: '25',
          group: 'AppConfig.smtp',
          key: 'SMTP_PORT',
          readers: [{
            config: 'AppConfig',
            field: 'smtp.port',
            required: false,
            type: 'integer',
          }],
          required: false,
          secret: false,
          type: 'integer',
        },
      ])
    })

    it('should name the readers of a variable and their scope', () => {
      // Given:
      const billing = TsFoundation.newScope({ name: 'billing' })

      Config.register({ of: DbConfig })
      Config.register({
        of: DbConfig,
        scope: billing,
      })

      // When:
      const [host] = Config.variables()

      // Then:
      expect(host?.readers).toStrictEqual([
        expect.objectContaining({ config: 'DbConfig' }),
        expect.objectContaining({ scope: 'billing' }),
      ])
      expect(host?.conflict).toBe(false)
    })

    it('should list only a scope\'s variables', () => {
      // Given:
      const billing = TsFoundation.newScope({ name: 'billing' })

      Config.register({ of: AppConfig })
      Config.register({
        of: SmtpConfig,
        scope: billing,
      })

      // When:
      const result = Config.variables({ scope: billing })

      // Then:
      expect(result.map(({ key }) => key)).toEqual(['SMTP_HOST', 'SMTP_PORT'])
    })

    it.each<[string, () => object]>([
      ['types', () => {
        class Other {

          @Field.Int({ alias: 'DB_HOST' })
          host: number

        }

        return Other
      }],
      ['being required', () => {
        class Other {

          @Field.String({
            alias: 'DB_HOST',
            optional: true,
          })
          host?: string

        }

        return Other
      }],
      ['being required with a group', () => {
        class Inner {

          @Field.String({ alias: 'DB_HOST' })
          host: string

        }

        class Other {

          @Field.Object({
            of: Inner,
            optional: true,
          })
          inner?: Inner

        }

        return Other
      }],
    ])('should mark a variable whose readers differ in %s as a conflict', (_case, classOf) => {
      // Given:
      Config.register({ of: DbConfig })
      Reflect.apply(Config.register, undefined, [{ of: classOf() }])

      // When:
      const [host] = Config.variables()

      // Then:
      expect(host?.conflict).toBe(true)
    })

    it('should mark a variable secret when one reader holds it secret', () => {
      // Given:
      class Other {

        @Field.String({ alias: 'DB_PASSWORD' })
        password: string

      }

      Config.register({ of: Other })
      Config.register({ of: DbConfig })

      // When:
      const password = Config.variables().find(({ key }) => key === 'DB_PASSWORD')

      // Then:
      expect(password?.secret).toBe(true)
    })

    it('should give a variable the nearest optional group holding it', () => {
      // Given:
      class Outer {

        @Field.String({ alias: 'OUTER' })
        name: string

        @Field.Object({
          of: SmtpConfig,
          optional: true,
        })
        smtp?: SmtpConfig

      }

      class Root {

        @Field.Object({
          of: Outer,
          optional: true,
        })
        outer?: Outer

      }

      Config.register({ of: Root })

      // When:
      const result = Config.variables()

      // Then:
      expect(result.map(({ group, key }) => [key, group])).toEqual([
        ['OUTER', 'Root.outer'],
        ['SMTP_HOST', 'Root.outer.smtp'],
        ['SMTP_PORT', 'Root.outer.smtp'],
      ])
    })

  })

  describe('whether a variable is required', () => {

    it.each<[string, FieldDecorator<any>, boolean]>([
      ['a plain field', Field.Int({ alias: 'VALUE' }), true],
      ['an optional field', Field.Int({
        alias: 'VALUE',
        optional: true,
      }), false],
      ['a field with a default', Field.Int({
        alias: 'VALUE',
        default: 1,
      }), false],
      ['a field with a fallback', Field.Int({
        alias: 'VALUE',
        fallback: 1,
      }), false],
      ['a field read when', Field.Int({
        alias: 'VALUE',
        when: () => true,
      }), false],
    ])('should be told for %s', (_case, field, required) => {
      // Given:
      class Holder {

        value?: unknown

      }

      field(Holder.prototype, 'value')
      Config.register({ of: Holder })

      // When:
      const [variable] = Config.variables()

      // Then:
      expect(variable?.required).toBe(required)
    })

  })

  describe('the type of a variable', () => {

    it.each<[string, FieldDecorator<any>, string]>([
      ['a format', Field.Email({ alias: 'VALUE' }), 'string (email)'],
      ['an enum', Field.Enum({
        alias: 'VALUE',
        of: ['a', 'b'],
      }), 'a | b'],
      ['a nullable enum', Field.Enum({
        alias: 'VALUE',
        nullable: true,
        of: ['a', 'b'],
      }), 'a | b'],
      ['a nullable number', Field.Int({
        alias: 'VALUE',
        nullable: true,
      }), 'integer'],
      ['JSON', Field.Json({
        alias: 'VALUE',
        of: Field.Int(),
      }), 'json'],
      ['any value', Field.Allow({ alias: 'VALUE' }), 'any'],
      ['a schema of its library', Field.Schema({
        alias: 'VALUE',
        schema: z.url(),
      }), 'string (uri)'],
    ])('should name %s', (_case, field, type) => {
      expect(typeOf(field)).toBe(type)
    })

  })

  describe('the example of a variable', () => {

    it.each<[string, FieldDecorator<any>, string]>([
      ['the example given, encoded', Field.Date({
        alias: 'VALUE',
        example: new Date('2026-03-04T00:00:00Z'),
      }), '2026-03-04T00:00:00.000Z'],
      ['the default given as a value', Field.Int({
        alias: 'VALUE',
        default: 8,
      }), '8'],
      ['one made, for a default given as a factory', Field.Int({
        alias: 'VALUE',
        default: () => 8,
      }), '0'],
      ['an email', Field.Email({ alias: 'VALUE' }), 'user@example.com'],
      ['a uuid', Field.Uuid({ alias: 'VALUE' }), '00000000-0000-4000-8000-000000000000'],
      ['a url', Field.Url({ alias: 'VALUE' }), 'https://example.com'],
      ['a date', Field.Date({ alias: 'VALUE' }), '2026-01-01T00:00:00.000Z'],
      ['a pattern', Field.String({
        alias: 'VALUE',
        pattern: /^[a-z]+$/,
      }), '<matches ^[a-z]+$>'],
      ['a string padded to its min', Field.String({
        alias: 'VALUE',
        min: 9,
      }), 'examplexx'],
      ['a string cut to its max', Field.String({
        alias: 'VALUE',
        max: 3,
      }), 'exa'],
      ['an integer at its min', Field.Int({
        alias: 'VALUE',
        min: 5,
      }), '5'],
      ['an integer within its max', Field.Int({
        alias: 'VALUE',
        max: -2,
      }), '-2'],
      ['an integer at a multiple', Field.Int({
        alias: 'VALUE',
        min: 5,
        multiple_of: 4,
      }), '8'],
      ['a float', Field.Float({ alias: 'VALUE' }), '0'],
      ['a boolean', Field.Boolean({ alias: 'VALUE' }), 'false'],
      ['an enum', Field.Enum({
        alias: 'VALUE',
        of: ['b', 'a'],
      }), 'b'],
      ['JSON of a class', Field.Json({
        alias: 'VALUE',
        of: SmtpConfig,
      }), '{"SMTP_HOST":"example","SMTP_PORT":25}'],
      ['an array default, as JSON', Field.Array({
        alias: 'VALUE',
        default: [1, 2],
        of: Field.Int(),
      }), '[1,2]'],
      ['JSON of a class, its fields\' examples used', Field.Json({
        alias: 'VALUE',
        of: DbConfig,
      }), '{"DB_HOST":"db.local","DB_PORT":5432,"DB_PASSWORD":"example"}'],
      ['JSON of a list', Field.Json({
        alias: 'VALUE',
        of: Field.Array({ of: Field.Boolean() }),
      }), '[false]'],
      ['JSON of a record', Field.Json({
        alias: 'VALUE',
        of: Field.Record({ of: Field.Int() }),
      }), '{}'],
      ['any value', Field.Allow({ alias: 'VALUE' }), '<value>'],
      ['a secret without an example', Field.String({
        alias: 'VALUE',
        default: 'hidden',
        secret: true,
      }), '<secret>'],
      ['a secret, its example given', Field.String({
        alias: 'VALUE',
        example: 'shown',
        secret: true,
      }), 'shown'],
      ['a JSON secret, its example as the field encodes it', Field.Json({
        alias: 'VALUE',
        example: { retries: 3 },
        of: Field.Record({ of: Field.Int() }),
        secret: true,
      }), '{"retries":3}'],
      ['a date secret, its example as the field encodes it', Field.Date({
        alias: 'VALUE',
        example: new Date('2026-01-01T00:00:00.000Z'),
        secret: true,
      }), '2026-01-01T00:00:00.000Z'],
    ])('should be %s', (_case, field, example) => {
      expect(exampleOf(field)).toBe(example)
    })

  })

  describe('Config.example', () => {

    it('should set required variables, comment out optional ones and group optional groups', () => {
      // Given:
      Config.register({ of: AppConfig })

      // When:
      const result = Config.example()

      // Then:
      expect(result).toBe([
        'DB_HOST=db.local',
        '# DB_PASSWORD=<secret>',
        '# DB_PORT=5432',
        '',
        '# AppConfig.smtp (optional): set all of these, or none',
        '# SMTP_HOST=example',
        '# SMTP_PORT=25',
        '',
      ].join('\n'))
    })

    it('should quote a value holding spaces and note a conflict', () => {
      // Given:
      class One {

        @Field.String({
          alias: 'GREETING',
          example: 'hello there',
        })
        greeting: string

      }

      class Two {

        @Field.Int({ alias: 'GREETING' })
        greeting: number

      }

      Config.register({ of: One })
      Config.register({ of: Two })

      // When:
      const result = Config.example()

      // Then:
      expect(result).toBe('GREETING=\'hello there\'  # read differently, see the variables\n')
    })

    it('should be empty without configs', () => {
      expect(Config.example()).toBe('')
    })

    it.each([
      ['a space', 'hello there'],
      ['JSON', '{"url":"redis://localhost:6379"}'],
      ['a single quote', 'it\'s'],
      ['both quotes', 'it\'s "here"'],
      ['a #', 'a#b'],
      ['a backslash', 'C:\\path'],
      ['a leading double quote', '"quoted"'],
      ['nothing', ''],
    ])('should write a value with %s so dotenv reads it back as it is', (_case, value) => {
      // Given:
      class Quoted {

        @Field.String({
          alias: 'QUOTED',
          example: value,
        })
        quoted: string

      }

      Config.register({ of: Quoted })

      // When:
      const { QUOTED } = parse(Config.example())

      // Then:
      expect(QUOTED).toBe(value)
    })

  })

  describe('Config.markdown', () => {

    it('should write the table, the conflicts and the example', () => {
      // Given:
      class Other {

        @Field.Int({ alias: 'DB_HOST' })
        host: number

      }

      Config.register({ of: DbConfig })
      Config.register({
        of: Other,
        scope: TsFoundation.newScope({ name: 'billing' }),
      })

      // When:
      const result = Config.markdown()

      // Then:
      expect(result).toBe([
        '| Variable    | Type                   | Required | Default | Description   | Read by                             |',
        '|-------------|------------------------|----------|---------|---------------|-------------------------------------|',
        '| DB_HOST ⚠   | conflicting, see below | yes      |         | Database host | DbConfig.host, Other.host (billing) |',
        '| DB_PASSWORD | string, secret         | no       |         |               | DbConfig.password                   |',
        '| DB_PORT     | integer                | no       | `5432`  |               | DbConfig.port                       |',
        '',
        '**DB_HOST** is read differently:',
        '- DbConfig.host: string, required',
        '- Other.host (billing): integer, required',
        '',
        '## Example',
        '',
        '```dotenv',
        'DB_HOST=db.local  # read differently, see the variables',
        '# DB_PASSWORD=<secret>',
        '# DB_PORT=5432',
        '```',
        '',
      ].join('\n'))
    })

    it('should mark a variable of an optional group as required with the group, and escape bars', () => {
      // Given:
      class Mode {

        @Field.Enum({
          alias: 'MODE',
          of: ['a', 'b'],
        })
        mode: string

      }

      Config.register({ of: AppConfig })
      Config.register({ of: Mode })

      // When:
      const result = Config.markdown({ example: false })

      // Then:
      expect(result).toContain('| with `SMTP_HOST`, `SMTP_PORT` |')
      expect(result).toContain('| a \\| b ')
      expect(result).not.toContain('## Example')
    })

    it('should write only a scope\'s variables', () => {
      // Given:
      const billing = TsFoundation.newScope({ name: 'billing' })

      Config.register({ of: AppConfig })
      Config.register({
        of: SmtpConfig,
        scope: billing,
      })

      // When:
      const result = Config.markdown({ scope: billing })

      // Then:
      expect(result).not.toContain('DB_HOST')
      expect(result).toContain('SMTP_HOST')
    })

  })

  describe('when an example is not a value its field takes', () => {

    it.each<[string, FieldDecorator<any>]>([
      ['a value', Field.Int({
        alias: 'VALUE',
        example: -1,
        min: 0,
      })],
      ['a secret', Field.String({
        alias: 'VALUE',
        example: 'ab',
        min: 5,
        secret: true,
      })],
    ])('should throw TypeFailure at register for %s', (_case, field) => {
      // Given:
      class Holder {

        value?: unknown

      }

      field(Holder.prototype, 'value')

      // When:
      const call = (): unknown => Config.register({ of: Holder })

      // Then:
      expect(call).toThrow(TypeFailure)
    })

  })

})

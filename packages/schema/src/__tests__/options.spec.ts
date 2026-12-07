import { faker } from '@faker-js/faker'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  Mock,
  vi,
} from 'vitest'

import { Field, Schema } from '..'

import { holderOf, parsed } from './holder'

describe('the field options', () => {

  const thrown = (e: unknown) => (): never => {
    throw e
  }

  let value: string
  let other: string

  beforeEach(() => {
    value = faker.string.alpha(10)
    other = faker.string.alpha(12)
  })

  afterEach(() => {
    vi.resetAllMocks()
  })

  describe('happy path', () => {

    describe('when the key is missing', () => {

      it('should report it as required', () => {
        expect(Schema.safeParse({
          of: holderOf(Field.String()),
          value: {},
        })).toEqual({
          issues: [{
            code: 'required',
            message: 'Required',
            path: 'value',
          }],
          success: false,
        })
      })

      it('should leave an optional field out', () => {
        // When:
        const result = Schema.safeParse({
          of: holderOf(Field.String({ optional: true })),
          value: {},
        })

        // Then:
        expect(result).toEqual({
          success: true,
          value: {},
        })
        expect(result.success && 'value' in result.value).toBe(false)
      })

      it.each<[string, string | (() => string)]>([
        ['a value', 'fixed'],
        ['a factory', () => 'made'],
      ])('should take the default from %s', (_case, fallback) => {
        expect(Schema.safeParse({
          of: holderOf(Field.String({ default: fallback })),
          value: {},
        })).toEqual({
          success: true,
          value: { value: typeof fallback === 'function' ? fallback() : fallback },
        })
      })

    })

    describe('when the value is null', () => {

      it('should keep it for a nullable field', () => {
        expect(parsed(Field.Int({ nullable: true }), null)).toEqual({
          success: true,
          value: { value: null },
        })
      })

    })

    describe('when when is given', () => {

      it('should skip the field when it is false, even if invalid', () => {
        // When:
        const result = parsed(Field.Int({ when: () => false }), value)

        // Then:
        expect(result).toEqual({
          success: true,
          value: {},
        })
      })

      it('should check the field against the whole input when it is true', () => {
        // Given:
        const when = vi.fn().mockReturnValue(true)

        // When:
        const result = parsed(Field.Int({ when }), value)

        // Then:
        expect(when).toHaveBeenCalledExactlyOnceWith({ value })
        expect(result.success).toBe(false)
      })

    })

    describe('when before is given', () => {

      it('should run on the value as given, before the conversion', () => {
        // Given:
        const before = vi.fn().mockReturnValue('42')

        // When:
        const result = parsed(Field.Int({ before }), value)

        // Then:
        expect(before).toHaveBeenCalledExactlyOnceWith(value)
        expect(result).toEqual({
          success: true,
          value: { value: 42 },
        })
      })

    })

    describe('when after is given', () => {

      it('should run on the validated value', () => {
        // When:
        const result = parsed(Field.Int({ after: number => number * 2 }), '21')

        // Then:
        expect(result).toEqual({
          success: true,
          value: { value: 42 },
        })
      })

    })

    describe('when check is given', () => {

      let check: Mock

      beforeEach(() => {
        check = vi.fn()
      })

      it('should keep a value it accepts, and get the whole input', () => {
        // Given:
        check.mockReturnValue(true)

        // When:
        const result = parsed(Field.String({ check }), value)

        // Then:
        expect(result.success).toBe(true)
        expect(check).toHaveBeenCalledExactlyOnceWith(value, { value })
      })

      it.each<[string, boolean | string, string]>([
        ['false', false, 'Invalid value'],
        ['a message', 'must be special', 'must be special'],
      ])('should report a value it rejects with %s', (_case, verdict, message) => {
        // Given:
        check.mockReturnValue(verdict)

        // When:
        const result = parsed(Field.String({ check }), value)

        // Then:
        expect(result).toEqual({
          issues: [{
            code: 'custom',
            message,
            path: 'value',
          }],
          success: false,
        })
      })

    })

    describe('when alias is given', () => {

      it('should read the alias key and keep the property name', () => {
        // When:
        const result = Schema.safeParse({
          of: holderOf(Field.String({ alias: 'the-value' })),
          value: {
            'the-value': value,
            value: other,
          },
        })

        // Then:
        expect(result).toEqual({
          success: true,
          value: { value },
        })
      })

    })

    describe('when fallback is given', () => {

      it.each<[string, string | (() => string)]>([
        ['a value', 'fixed'],
        ['a factory', () => 'made'],
      ])('should replace an invalid value with %s', (_case, fallback) => {
        expect(parsed(Field.String({
          fallback,
          min: 100,
        }), value)).toEqual({
          success: true,
          value: { value: typeof fallback === 'function' ? fallback() : fallback },
        })
      })

      it('should replace a missing value', () => {
        expect(Schema.safeParse({
          of: holderOf(Field.String({ fallback: other })),
          value: {},
        })).toEqual({
          success: true,
          value: { value: other },
        })
      })

      it('should keep a valid value', () => {
        expect(parsed(Field.String({ fallback: other }), value)).toEqual({
          success: true,
          value: { value },
        })
      })

    })

    describe('when message is given', () => {

      it.each<[string, unknown]>([
        ['an invalid value', 42],
        ['a missing value', undefined],
      ])('should replace the message of %s', (_case, given) => {
        expect(parsed(Field.String({ message: 'Give a name' }), given)).toEqual({
          issues: [expect.objectContaining({ message: 'Give a name' })],
          success: false,
        })
      })

    })

  })

  describe('error paths', () => {

    describe('when an option throws', () => {

      it.each<[string, object]>([
        ['before', {
          before: () => {
            throw new Error('before failed')
          },
        }],
        ['check', {
          check: () => {
            throw new Error('check failed')
          },
        }],
        ['after', { after: thrown('after failed') }],
      ])('should report what %s threw', (name, options) => {
        expect(parsed(Field.String(options), value)).toEqual({
          issues: [{
            code: 'custom',
            message: `${ name } failed`,
            path: 'value',
          }],
          success: false,
        })
      })

    })

  })

})

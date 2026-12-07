import { TypeFailure } from '@ts-foundation/core/exceptions'
import { describe, expect, it } from 'vitest'

import { Field, FieldDecorator } from '..'

import { parsed } from './holder'

describe('Field checks', () => {

  describe('happy path', () => {

    describe('when a value passes a format', () => {

      it.each<[string, FieldDecorator<any>, string]>([
        ['an Email with dotted parts and a tag', Field.Email(), 'first.last+tag@mail.example.co'],
        ['an Email with an apostrophe', Field.Email(), 'o\'neil@example.org'],
        ['a Uuid of version 7', Field.Uuid(), '0190f3b4-5c6d-7e8f-9a0b-1c2d3e4f5a6b'],
        ['a Uuid in upper case', Field.Uuid(), '6F1C2A9E-2B8F-4D0E-9A51-3C7E5F2D8B10'],
        ['the nil Uuid', Field.Uuid(), '00000000-0000-0000-0000-000000000000'],
        ['the max Uuid', Field.Uuid(), 'ffffffff-ffff-ffff-ffff-ffffffffffff'],
        ['an http Url with a port', Field.Url(), 'http://localhost:3000/health'],
        ['an https Url with its scheme in upper case', Field.Url(), 'HTTPS://example.com'],
        ['a mailto Url among the protocols given', Field.Url({ protocols: ['mailto:'] }), 'mailto:team@example.com'],
        ['a Url of a protocol given in upper case', Field.Url({ protocols: ['FTP:'] }), 'ftp://files.example.com/a'],
      ])('should accept %s', (_case, field, value) => {
        expect(parsed(field, value)).toEqual({
          success: true,
          value: { value },
        })
      })

      it('should keep a Url trimmed', () => {
        // When:
        const result = parsed(Field.Url(), '  https://example.com/a  ')

        // Then:
        expect(result).toEqual({
          success: true,
          value: { value: 'https://example.com/a' },
        })
      })

    })

    describe('when a number is a multiple of a decimal step', () => {

      it.each<[string, FieldDecorator<any>, number]>([
        ['0.3 of 0.1', Field.Float({ multiple_of: 0.1 }), 0.3],
        ['0.0000003 of 1e-7', Field.Float({ multiple_of: 1e-7 }), 0.0000003],
        ['an integer of 5', Field.Int({ multiple_of: 5 }), 35],
      ])('should accept %s', (_case, field, value) => {
        expect(parsed(field, value)).toEqual({
          success: true,
          value: { value },
        })
      })

    })

    describe('when a pattern has a flag JSON Schema can write', () => {

      it.each<[string, RegExp]>([
        ['g', /^a/g],
        ['y', /a/y],
        ['u', /^\p{L}+$/u],
      ])('should accept %s and check every value alike', (_case, pattern) => {
        // Given:
        const field = Field.String({ pattern })

        // When:
        const first = parsed(field, 'abc')
        const second = parsed(field, 'abc')

        // Then:
        expect(first).toEqual(second)
        expect(first).toHaveProperty('success', true)
      })

    })

  })

  describe('edge cases', () => {

    describe('when a value is of another type', () => {

      it.each<[string, FieldDecorator<any>, unknown, string]>([
        ['null to a String', Field.String(), null, 'Invalid input: expected string, received null'],
        ['an array to a String', Field.String(), [], 'Invalid input: expected string, received array'],
        ['a Date to a String', Field.String(), new Date(), 'Invalid input: expected string, received Date'],
        ['NaN to an Int', Field.Int(), Number.NaN, 'Invalid input: expected number, received NaN'],
        ['Infinity to a Float', Field.Float(), Infinity, 'Invalid input: expected number, received Infinity'],
        ['-Infinity to a Float', Field.Float(), -Infinity, 'Invalid input: expected number, received -Infinity'],
        ['a bigint to an Int', Field.Int(), 1n, 'Invalid input: expected number, received bigint'],
        ['a decimal to an Int', Field.Int(), 1.5, 'Invalid input: expected int, received number'],
        ['an invalid Date', Field.Date(), new Date('x'), 'Invalid input: expected date, received Invalid Date'],
        ['null to a Boolean', Field.Boolean(), null, 'Invalid input: expected boolean, received null'],
      ])('should name %s as zod does', (_case, field, value, message) => {
        expect(parsed(field, value)).toEqual({
          issues: [{
            code: 'invalid_type',
            message,
            path: 'value',
          }],
          success: false,
        })
      })

    })

    describe('when an Int is beyond the safe range', () => {

      it.each<[string, number, string, string]>([
        ['above', 2 ** 60, 'too_big', 'Too big: expected int to be <=9007199254740991'],
        ['below', -(2 ** 60), 'too_small', 'Too small: expected int to be >=-9007199254740991'],
      ])('should report it %s', (_case, value, code, message) => {
        expect(parsed(Field.Int(), value)).toEqual({
          issues: [{
            code,
            message,
            path: 'value',
          }],
          success: false,
        })
      })

    })

  })

  describe('error paths', () => {

    describe('when a value breaks a rule', () => {

      it.each<[string, FieldDecorator<any>, unknown, string, string]>([
        ['String min', Field.String({ min: 12 }), 'short', 'too_small', 'Too small: expected string to have >=12 characters'],
        ['String max', Field.String({ max: 2 }), 'abc', 'too_big', 'Too big: expected string to have <=2 characters'],
        ['String pattern', Field.String({ pattern: /^a/ }), 'b', 'invalid_format', 'Invalid string: must match pattern /^a/'],
        ['Email', Field.Email(), 'a@b', 'invalid_format', 'Invalid email address'],
        ['Url', Field.Url(), 'example.com', 'invalid_format', 'Invalid URL'],
        ['Uuid', Field.Uuid(), '123e4567-e89b-02d3-a456-426614174000', 'invalid_format', 'Invalid UUID'],
        ['Int min', Field.Int({ min: 3 }), 1, 'too_small', 'Too small: expected number to be >=3'],
        ['Float max', Field.Float({ max: 10 }), 10.5, 'too_big', 'Too big: expected number to be <=10'],
        ['Int multiple_of', Field.Int({ multiple_of: 5 }), 7, 'not_multiple_of', 'Invalid number: must be a multiple of 5'],
        [
          'Date min',
          Field.Date({ min: new Date('2026-01-01T00:00:00Z') }),
          new Date('2025-12-31T00:00:00Z'),
          'too_small',
          'Too small: expected date to be >=2026-01-01T00:00:00.000Z',
        ],
        [
          'Date max',
          Field.Date({ max: new Date('2026-01-01T00:00:00Z') }),
          new Date('2026-01-02T00:00:00Z'),
          'too_big',
          'Too big: expected date to be <=2026-01-01T00:00:00.000Z',
        ],
      ])('should report %s with zod\'s code and message', (_case, field, value, code, message) => {
        expect(parsed(field, value)).toEqual({
          issues: [{
            code,
            message,
            path: 'value',
          }],
          success: false,
        })
      })

    })

    describe('when a value breaks several rules', () => {

      it('should report every rule of a String', () => {
        // When:
        const result = parsed(Field.String({
          min: 5,
          pattern: /^a/,
        }), 'bc')

        // Then:
        expect(result).toEqual({
          issues: [
            expect.objectContaining({ code: 'too_small' }),
            expect.objectContaining({ code: 'invalid_format' }),
          ],
          success: false,
        })
      })

      it('should report every rule of a number', () => {
        // When:
        const result = parsed(Field.Int({
          min: 10,
          multiple_of: 3,
        }), 4)

        // Then:
        expect(result).toEqual({
          issues: [
            expect.objectContaining({ code: 'too_small' }),
            expect.objectContaining({ code: 'not_multiple_of' }),
          ],
          success: false,
        })
      })

      it('should check a format only once the length passes', () => {
        // When:
        const result = parsed(Field.Email({ min: 10 }), 'x')

        // Then:
        expect(result).toEqual({
          issues: [expect.objectContaining({ code: 'too_small' })],
          success: false,
        })
      })

    })

    describe('when a value fails a format', () => {

      it.each<[string, FieldDecorator<any>, string]>([
        ['an Email without a top-level domain', Field.Email(), 'user@example'],
        ['an Email with two dots in a row', Field.Email(), 'a..b@example.com'],
        ['an Email with a quoted name', Field.Email(), '"a"@example.com'],
        ['an Email at an IP literal', Field.Email(), 'a@[127.0.0.1]'],
        ['an Email with a non-ASCII letter', Field.Email(), 'é@example.com'],
        ['a Uuid in braces', Field.Uuid(), '{6f1c2a9e-2b8f-4d0e-9a51-3c7e5f2d8b10}'],
        ['a Uuid of another variant', Field.Uuid(), '6f1c2a9e-2b8f-4d0e-ca51-3c7e5f2d8b10'],
        ['a javascript Url', Field.Url(), 'javascript:alert(1)'],
        ['a data Url', Field.Url(), 'data:text/html,hi'],
        ['an ftp Url by default', Field.Url(), 'ftp://files.example.com/a'],
        ['an https Url when only mailto is given', Field.Url({ protocols: ['mailto:'] }), 'https://example.com'],
      ])('should refuse %s', (_case, field, value) => {
        expect(parsed(field, value)).toEqual({
          issues: [expect.objectContaining({ code: 'invalid_format' })],
          success: false,
        })
      })

    })

    describe('when a pattern has a flag JSON Schema cannot write', () => {

      it.each<[string, () => unknown]>([
        ['i on a String', () => Field.String({ pattern: /^a/i })],
        ['m on an Email', () => Field.Email({ pattern: /^a/m })],
        ['s on a Url', () => Field.Url({ pattern: /^a.b/s })],
        ['i on a Uuid', () => Field.Uuid({ pattern: /^a/i })],
      ])('should throw TypeFailure for %s', (_case, declare) => {
        expect(declare).toThrow(TypeFailure)
      })

    })

    describe('when Url is given protocols it cannot use', () => {

      it.each<[string, unknown]>([
        ['an empty list', []],
        ['a protocol without its colon', ['https']],
        ['a protocol that is no scheme', ['://']],
        ['no list', 'https:'],
      ])('should throw TypeFailure for %s', (_case, protocols) => {
        expect(() => Reflect.apply(Field.Url, undefined, [{ protocols }])).toThrow(TypeFailure)
      })

    })

  })

})

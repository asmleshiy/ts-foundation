import { faker } from '@faker-js/faker'
import { describe, expect, it } from 'vitest'

import { Field, FieldDecorator } from '..'

import { parsed } from './holder'

const UUID = '6f1c2a9e-2b8f-4d0e-9a51-3c7e5f2d8b10'

describe('Field', () => {

  describe('happy path', () => {

    describe('when a value of the field\'s type is given', () => {

      it.each<[string, FieldDecorator<any>, unknown]>([
        ['String', Field.String(), 'text'],
        ['Email', Field.Email(), 'user@example.com'],
        ['Uuid', Field.Uuid(), UUID],
        ['Url', Field.Url(), 'https://example.com/a'],
        ['Int', Field.Int(), 42],
        ['Float', Field.Float(), 4.2],
        ['Boolean', Field.Boolean(), false],
        ['Date', Field.Date(), new Date('2026-01-02T03:04:05Z')],
        ['Allow', Field.Allow(), { any: ['thing'] }],
      ])('should keep it for %s', (_case, field, value) => {
        expect(parsed(field, value)).toEqual({
          success: true,
          value: { value },
        })
      })

    })

    describe('when a string is given to a field of another type', () => {

      it.each<[string, FieldDecorator<any>, string, unknown]>([
        ['Int from digits', Field.Int(), '42', 42],
        ['Int from a signed number with spaces', Field.Int(), ' -7 ', -7],
        ['Float from a decimal', Field.Float(), '4.25', 4.25],
        ['Float from an exponent', Field.Float(), '1e3', 1_000],
        ['Boolean from true', Field.Boolean(), 'true', true],
        ['Boolean from 1', Field.Boolean(), '1', true],
        ['Boolean from FALSE', Field.Boolean(), ' FALSE ', false],
        ['Boolean from 0', Field.Boolean(), '0', false],
        ['Date from a day', Field.Date(), '2026-01-02', new Date('2026-01-02T00:00:00Z')],
        ['Date from a time without a zone, as UTC', Field.Date(), '2026-01-02 10:30', new Date('2026-01-02T10:30:00Z')],
        ['Date from a time with seconds', Field.Date(), '2026-01-02T10:30:15.250', new Date('2026-01-02T10:30:15.250Z')],
        ['Date from a time with an offset', Field.Date(), '2026-01-02T10:30:00+02:00', new Date('2026-01-02T08:30:00Z')],
        ['Date from a time in UTC', Field.Date(), '2026-01-02T10:30:15.250Z', new Date('2026-01-02T10:30:15.250Z')],
        ['Date from a time with an offset without a colon', Field.Date(), '2026-01-02T10:30+0200', new Date('2026-01-02T08:30:00Z')],
        ['Date from a time with a zone among spaces', Field.Date(), ' 2026-01-02T10:30:00Z ', new Date('2026-01-02T10:30:00Z')],
        ['Date from a timestamp', Field.Date(), '1767225600000', new Date(1_767_225_600_000)],
      ])('should convert it for %s', (_case, field, text, value) => {
        expect(parsed(field, text)).toEqual({
          success: true,
          value: { value },
        })
      })

      it('should take a Date as a timestamp number', () => {
        expect(parsed(Field.Date(), 1_767_225_600_000)).toEqual({
          success: true,
          value: { value: new Date(1_767_225_600_000) },
        })
      })

    })

    describe('when a string field has options', () => {

      it.each<[string, FieldDecorator<string>, string, string]>([
        ['trim', Field.String({ trim: true }), '  text  ', 'text'],
        ['lower case', Field.String({ case: 'lower' }), 'TeXt', 'text'],
        ['upper case', Field.String({ case: 'upper' }), 'TeXt', 'TEXT'],
        ['trim on an email', Field.Email({ trim: true }), ' user@example.com ', 'user@example.com'],
      ])('should apply %s', (_case, field, text, value) => {
        expect(parsed(field, text)).toEqual({
          success: true,
          value: { value },
        })
      })

    })

    describe('when a Float rounds', () => {

      it('should round to the decimal places', () => {
        expect(parsed(Field.Float({ round: 2 }), 3.14159)).toEqual({
          success: true,
          value: { value: 3.14 },
        })
      })

    })

  })

  describe('error paths', () => {

    describe('when a value is not of the field\'s type', () => {

      it.each<[string, FieldDecorator<any>, unknown, string]>([
        ['String from a number', Field.String(), 42, 'invalid_type'],
        ['Email from text', Field.Email(), 'not an email', 'invalid_format'],
        ['Uuid from text', Field.Uuid(), 'not a uuid', 'invalid_format'],
        ['Url from text', Field.Url(), 'not a url', 'invalid_format'],
        ['Int from a decimal string', Field.Int(), '4.2', 'invalid_type'],
        ['Int from text', Field.Int(), 'abc', 'invalid_type'],
        ['Int from hex', Field.Int(), '0x10', 'invalid_type'],
        ['Int from digits among text', Field.Int(), 'a42b', 'invalid_type'],
        ['Int from an object', Field.Int(), {}, 'invalid_type'],
        ['Float from an empty string', Field.Float(), '', 'invalid_type'],
        ['Boolean from yes', Field.Boolean(), 'yes', 'invalid_type'],
        ['Boolean from 2', Field.Boolean(), 2, 'invalid_type'],
        ['Date from a word', Field.Date(), 'tomorrow', 'invalid_type'],
        ['Date from a date that is not ISO', Field.Date(), 'March 7, 2026', 'invalid_type'],
        ['Date from an impossible day', Field.Date(), '2026-13-45', 'invalid_type'],
        ['Date from an impossible time with a zone', Field.Date(), '2026-01-02T25:00:00Z', 'invalid_type'],
        ['Date from a time with a zone and more text', Field.Date(), '2026-01-02T10:30:00Z later', 'invalid_type'],
        ['String from null', Field.String(), null, 'invalid_type'],
      ])('should report it for %s', (_case, field, value, code) => {
        expect(parsed(field, value)).toEqual({
          issues: [{
            code,
            message: expect.any(String),
            path: 'value',
          }],
          success: false,
        })
      })

    })

    describe('when a value breaks a constraint', () => {

      it.each<[string, FieldDecorator<any>, unknown, string]>([
        ['String min', Field.String({ min: 3 }), 'ab', 'too_small'],
        ['String max', Field.String({ max: 2 }), 'abc', 'too_big'],
        ['String pattern', Field.String({ pattern: /^a/ }), 'b', 'invalid_format'],
        ['Email min', Field.Email({ min: 50 }), 'user@example.com', 'too_small'],
        ['Int min', Field.Int({ min: 5 }), 3, 'too_small'],
        ['Int max', Field.Int({ max: 5 }), 9, 'too_big'],
        ['Int multiple_of', Field.Int({ multiple_of: 3 }), 4, 'not_multiple_of'],
        ['Float min', Field.Float({ min: 1.5 }), 1.4, 'too_small'],
        ['Float max', Field.Float({ max: 1.5 }), 1.6, 'too_big'],
        ['Float multiple_of', Field.Float({ multiple_of: 0.5 }), 0.3, 'not_multiple_of'],
        ['Date min', Field.Date({ min: new Date('2026-01-01') }), '2025-12-31', 'too_small'],
        ['Date max', Field.Date({ max: new Date('2026-01-01') }), '2026-01-02', 'too_big'],
      ])('should report %s', (_case, field, value, code) => {
        expect(parsed(field, value)).toEqual({
          issues: [expect.objectContaining({ code })],
          success: false,
        })
      })

    })

    describe('when coerce is false', () => {

      it.each<[string, FieldDecorator<any>, string]>([
        ['Int', Field.Int({ coerce: false }), '42'],
        ['Boolean', Field.Boolean({ coerce: false }), 'true'],
        ['Date', Field.Date({ coerce: false }), '2026-01-02'],
        ['Float', Field.Float({ coerce: false }), faker.number.float().toString()],
      ])('should keep a string out of %s', (_case, field, text) => {
        expect(parsed(field, text)).toEqual({
          issues: [expect.objectContaining({ code: 'invalid_type' })],
          success: false,
        })
      })

    })

  })

})

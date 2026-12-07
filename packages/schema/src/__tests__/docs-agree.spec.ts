import { Ajv2020 } from 'ajv/dist/2020.js'
import addFormats from 'ajv-formats'
import { describe, expect, it } from 'vitest'

import { Field, FieldDecorator, Schema } from '..'

import { holderOf, parsed } from './holder'

/**
 * `multipleOfPrecision` makes Ajv judge `multipleOf` as JSON Schema defines it, by the quotient being an integer, and
 * not by a float division that leaves `0.7 / 0.1` at 6.999….
 */
const ajv = new Ajv2020({
  multipleOfPrecision: 9,
  strict: false,
})

addFormats(ajv)

/**
 * @description Whether the JSON Schema a class holding `field` documents accepts `value` for it.
 */
const documented = (field: FieldDecorator<any>, value: unknown): boolean => {
  const { properties } = Schema.json({ of: holderOf(field) }) as { properties: { value: object } }

  return ajv.validate(properties.value, value)
}

const cases: [string, FieldDecorator<any>, unknown[]][] = [
  ['String', Field.String({
    max: 5,
    min: 2,
    pattern: /^a/,
  }), ['ab', 'abcde', 'a', 'abcdef', 'ba', 42, null]],
  ['Email', Field.Email(), [
    'user@example.com',
    'first.last+tag@mail.example.co',
    'o\'neil@example.org',
    'user@example',
    'a..b@example.com',
    '"a"@example.com',
    'a@[127.0.0.1]',
    'é@example.com',
    '.a@example.com',
    'not an email',
  ]],
  ['Email with a pattern', Field.Email({ pattern: /^a/ }), ['a@example.com', 'b@example.com', 'a@example']],
  ['Url', Field.Url(), [
    'https://example.com/a?b=c',
    'HTTP://localhost:3000',
    'javascript:alert(1)',
    'data:text/html,hi',
    'ftp://files.example.com',
    'example.com',
    'https://exa mple.com',
  ]],
  ['Url with protocols', Field.Url({ protocols: ['mailto:', 'https:'] }), [
    'mailto:team@example.com',
    'https://example.com',
    'http://example.com',
  ]],
  ['Uuid', Field.Uuid(), [
    '6f1c2a9e-2b8f-4d0e-9a51-3c7e5f2d8b10',
    '6F1C2A9E-2B8F-4D0E-9A51-3C7E5F2D8B10',
    '00000000-0000-0000-0000-000000000000',
    '6f1c2a9e-2b8f-0d0e-9a51-3c7e5f2d8b10',
    '6f1c2a9e-2b8f-4d0e-ca51-3c7e5f2d8b10',
    'not a uuid',
  ]],
  ['Int', Field.Int({
    coerce: false,
    max: 20,
    min: 1,
    multiple_of: 3,
  }), [3, 18, 0, 21, 4, 1.5, '3']],
  ['Float', Field.Float({
    coerce: false,
    min: 0.5,
    multiple_of: 0.1,
  }), [0.5, 0.3, 0.7, 0.75, '0.5']],
  ['Boolean', Field.Boolean({ coerce: false }), [true, false, 'true', 0]],
]

describe('the JSON Schema of a field', () => {

  describe.each(cases)('when the field is %s', (_name, field, values) => {

    it.each(values.map(value => [JSON.stringify(value), value]))('should agree with its check on %s', (_value, value) => {
      // When:
      const checked = parsed(field, value).success

      // Then:
      expect(documented(field, value)).toBe(checked)
    })

  })

})

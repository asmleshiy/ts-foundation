import { faker } from '@faker-js/faker'
import { TypeFailure } from '@ts-foundation/core/exceptions'
import { Ajv2020 } from 'ajv/dist/2020.js'
import { describe, expect, it } from 'vitest'

import { Field, Schema } from '..'

import { holderOf } from './holder'

class CardPayment {

  @Field.Enum({ of: ['card'] })
  kind: 'card'

  @Field.String({ secret: true })
  card_token: string

}

class BankPayment {

  @Field.Enum({ of: ['bank'] })
  kind: 'bank'

  @Field.String()
  iban: string

}

class Order {

  @Field.OneOf({ by: 'kind', of: { bank: BankPayment, card: CardPayment } })
  payment: BankPayment | CardPayment

}

class Event {

  @Field.OneOf({ by: 'type', of: { created: () => Created, deleted: () => Deleted } })
  body: Created | Deleted

}

class Created {

  @Field.Enum({ alias: 'type', of: ['created'] })
  event_type: 'created'

  @Field.String()
  name: string

}

class Deleted {

  @Field.Enum({ alias: 'type', of: ['deleted'] })
  event_type: 'deleted'

  @Field.Array({ max: 1, of: () => Event })
  causes: Event[]

}

const ajv = new Ajv2020({ strict: false })

describe('Field.OneOf', () => {

  describe('happy path', () => {

    it.each([
      ['card', CardPayment, { card_token: 'tok', kind: 'card' }],
      ['bank', BankPayment, { iban: 'DE00', kind: 'bank' }],
    ])('should parse a %s payment into an instance of its class', (_, Class, payment) => {
      // When:
      const result = Schema.parse({ of: Order, value: { payment } })

      // Then:
      expect(result.payment).toBeInstanceOf(Class)
      expect(result.payment).toEqual(expect.objectContaining(payment))
    })

    it('should report an issue inside the chosen class under the field\'s path', () => {
      // When:
      const result = Schema.safeParse({ of: Order, value: { payment: { iban: 42, kind: 'bank' } } })

      // Then:
      expect(result).toEqual({
        issues: [expect.objectContaining({ code: 'invalid_type', path: 'payment.iban' })],
        success: false,
      })
    })

    it('should pass strict on to the chosen class', () => {
      // When:
      const result = Schema.safeParse({
        of: Order,
        strict: true,
        value: { payment: { iban: 'DE00', kind: 'bank', note: faker.lorem.word() } },
      })

      // Then:
      expect(result).toEqual({
        issues: [expect.objectContaining({ code: 'unrecognized_keys', path: 'payment.note' })],
        success: false,
      })
    })

    it('should encode by the class the value was parsed as, masking its secrets', () => {
      // Given:
      const order = Schema.parse({ of: Order, value: { payment: { card_token: 'tok', kind: 'card' } } })

      // When:
      const result = Schema.encode({ mask_secrets: true, value: order })

      // Then:
      expect(result).toEqual({ payment: { card_token: '********', kind: 'card' } })
    })

    it('should encode a plain object by the class its by value names', () => {
      // When:
      const result = Schema.encode({
        mask_secrets: true,
        of: Order,
        value: { payment: { card_token: 'tok', kind: 'card' } },
      })

      // Then:
      expect(result).toEqual({ payment: { card_token: '********', kind: 'card' } })
    })

    it('should read by under an alias, and take lazy classes referring back to the holder', () => {
      // When:
      const result = Schema.parse({
        of: Event,
        value: { body: { causes: [{ body: { name: 'a', type: 'created' } }], type: 'deleted' } },
      })

      // Then:
      expect(result.body).toBeInstanceOf(Deleted)
      expect((result.body as Deleted).causes[0]?.body).toBeInstanceOf(Created)
      expect(Schema.encode({ value: result })).toEqual({
        body: { causes: [{ body: { name: 'a', type: 'created' } }], type: 'deleted' },
      })
    })

    it('should compose inside Field.Array, each item choosing its class', () => {
      // Given:
      class Checkout {

        @Field.Array({ of: Field.OneOf({ by: 'kind', of: { bank: BankPayment, card: CardPayment } }) })
        payments: (BankPayment | CardPayment)[]

      }

      // When:
      const result = Schema.safeParse({
        of: Checkout,
        value: { payments: [{ iban: 'DE00', kind: 'bank' }, { kind: 'cash' }] },
      })

      // Then:
      expect(result).toEqual({
        issues: [expect.objectContaining({ code: 'invalid_union', path: 'payments[1].kind' })],
        success: false,
      })
    })

    it('should take the common options: nullable and optional', () => {
      // Given:
      const Holder = holderOf(Field.OneOf({ by: 'kind', nullable: true, of: { bank: BankPayment }, optional: true }))

      // When:
      const results = [{ value: null }, {}].map(value => Schema.parse({ of: Holder, value }))

      // Then:
      expect(results).toEqual([expect.objectContaining({ value: null }), expect.not.objectContaining({ value: expect.anything() })])
    })

    it('should document oneOf the classes in JSON Schema, which accepts what the field accepts', () => {
      // When:
      const json = Schema.json({ of: Order })

      // Then:
      expect(json.properties).toEqual({
        payment: { oneOf: [{ $ref: '#/$defs/BankPayment' }, { $ref: '#/$defs/CardPayment' }] },
      })
      expect(ajv.validate(json, { payment: { iban: 'DE00', kind: 'bank' } })).toBe(true)
      expect(ajv.validate(json, { payment: { iban: 'DE00', kind: 'card' } })).toBe(false)
    })

    it('should add OpenAPI\'s discriminator, each class a component its mapping refers to', () => {
      // When:
      const { schemas } = Schema.openapi({ schemas: [Order] })

      // Then:
      expect(schemas.Order?.properties).toEqual({
        payment: {
          discriminator: {
            mapping: { bank: '#/components/schemas/BankPayment', card: '#/components/schemas/CardPayment' },
            propertyName: 'kind',
          },
          oneOf: [{ $ref: '#/components/schemas/BankPayment' }, { $ref: '#/components/schemas/CardPayment' }],
        },
      })
      expect(Object.keys(schemas).sort()).toEqual(['BankPayment', 'CardPayment', 'Order'])
    })

    it('should give Schema.describe the classes by their by values, their schemas inlined', () => {
      // When:
      const [payment] = Schema.describe({ of: Order })

      // Then:
      expect(payment?.kind).toBe('Field.OneOf')
      expect(payment?.variants).toEqual({ bank: BankPayment, card: CardPayment })
      expect(payment?.json).toEqual({ oneOf: [expect.objectContaining({ type: 'object' }), expect.objectContaining({ type: 'object' })] })
    })

  })

  describe('edge cases', () => {

    it.each([
      ['missing', { iban: 'DE00' }],
      ['unknown', { kind: 'cash' }],
      ['not a string', { kind: { bank: true } }],
    ])('should report a %s by value once, at <path>.<by>, listing the values', (_, payment) => {
      // When:
      const result = Schema.safeParse({ of: Order, value: { payment } })

      // Then:
      expect(result).toEqual({
        issues: [{ code: 'invalid_union', message: 'Invalid option: expected kind to be one of "bank"|"card"', path: 'payment.kind' }],
        success: false,
      })
    })

    it('should report a value that is no object at the field\'s path', () => {
      // When:
      const result = Schema.safeParse({ of: Order, value: { payment: [] } })

      // Then:
      expect(result).toEqual({
        issues: [expect.objectContaining({ code: 'invalid_type', path: 'payment' })],
        success: false,
      })
    })

    it('should not take a key of Object.prototype for a value of by', () => {
      // When:
      const result = Schema.safeParse({ of: Order, value: { payment: { kind: 'toString' } } })

      // Then:
      expect(result).toEqual(expect.objectContaining({ success: false }))
    })

    it('should not call its lazy references when declared', () => {
      // Given:
      let calls = 0

      // When:
      Field.OneOf({
        by: 'kind',
        of: {
          bank: () => {
            calls += 1

            return BankPayment
          },
        },
      })

      // Then:
      expect(calls).toBe(0)
    })

  })

  describe('error paths', () => {

    it.each<[string, unknown, string]>([
      ['no by', { of: { bank: BankPayment } }, 'Field.OneOf takes an input key as by'],
      ['an empty by', { by: '', of: { bank: BankPayment } }, 'Field.OneOf takes an input key as by'],
      ['no of', { by: 'kind' }, 'Field.OneOf takes a map of its by values to classes as of'],
      ['an empty of', { by: 'kind', of: {} }, 'Field.OneOf takes a map of its by values to classes as of'],
      ['a list as of', { by: 'kind', of: [BankPayment] }, 'Field.OneOf takes a map of its by values to classes as of'],
      ['a field in of', { by: 'kind', of: { bank: Field.String() } }, 'Field.OneOf takes a class or a function returning one for bank'],
    ])('should throw TypeFailure when declared with %s', (_, args, message) => {
      // When:
      const sut = () => Reflect.apply(Field.OneOf, undefined, [args])

      // Then:
      expect(sut).toThrow(TypeFailure)
      expect(sut).toThrow(message)
    })

    it('should throw TypeFailure on first use for a class not declaring by', () => {
      // Given:
      class Cash {

        @Field.Int()
        amount: number

      }

      const Holder = holderOf(Field.OneOf({ by: 'kind', of: { bank: BankPayment, cash: Cash } }))

      // When:
      const sut = () => Schema.parse({ of: Holder, value: { value: { iban: 'DE00', kind: 'bank' } } })

      // Then:
      expect(sut).toThrow(TypeFailure)
      expect(sut).toThrow('Field.OneOf takes classes declaring kind; Cash does not')
    })

    it('should throw TypeFailure encoding an object of none of its classes', () => {
      // When:
      const sut = () => Schema.encode({ of: Order, value: { payment: { kind: 'cash' } as never } })

      // Then:
      expect(sut).toThrow(TypeFailure)
      expect(sut).toThrow('Field.OneOf: the value is of none of its classes, nor names one by kind')
    })

  })

})

import { Fn } from '@ts-foundation/core/decorators'
import { Field, Schema } from '@ts-foundation/schema'
import { describe, test } from 'vitest'
import { z } from 'zod'

const BENCH_TIMEOUT_MS = 60_000

class Address {

  @Field.String() city: string

  @Field.String() street: string

}

class Order {

  @Field.Object({ of: Address }) address: Address

  @Field.Date() created_at: Date

  @Field.Email() email: string

  @Field.Uuid() id: string

  @Field.Boolean() paid: boolean

  @Field.Int({ min: 0 }) quantity: number

  @Field.Enum({ of: ['new', 'sent'] }) status: string

  @Field.Array({ of: Field.String() }) tags: string[]

}

const ORDER = z.object({
  address: z.object({
    city: z.string(),
    street: z.string(),
  }),
  created_at: z.coerce.date(),
  email: z.email(),
  id: z.uuid(),
  paid: z.boolean(),
  quantity: z.int().min(0),
  status: z.enum(['new', 'sent']),
  tags: z.array(z.string()),
})

const VALID = {
  address: {
    city: 'Some City',
    street: 'Some Street 1',
  },
  created_at: '2026-01-01T10:00:00.000Z',
  email: 'someone@example.com',
  id: '0b6e4f4e-7a35-4c1e-9d5e-3f2a1b0c9d8e',
  paid: true,
  quantity: 3,
  status: 'new',
  tags: ['a', 'b', 'c'],
}

const INVALID = {
  ...VALID,
  email: 'someone',
  quantity: -1,
  status: 'lost',
}

const ORDER_STANDARD = Schema.standard({ of: Order })

const bare = (order: unknown): unknown => order

const checked = Fn.Args({ of: [ORDER_STANDARD] })(function checked (order: Order): Order {
  return order
})

describe('the schema layer', () => {

  test('parsing a valid nested input', { timeout: BENCH_TIMEOUT_MS }, async ({ bench }) => {
    await bench.compare(
      bench('zod', () => ORDER.parse(VALID)),
      bench('Schema.parse, a class', () => Schema.parse({
        of: Order,
        value: VALID,
      })),
      bench('Schema.parse, a zod schema', () => Schema.parse({
        of: ORDER,
        value: VALID,
      })),
      bench('Schema.standard', () => ORDER_STANDARD['~standard'].validate(VALID)),
    )
  })

  test('reporting the issues of an invalid input', { timeout: BENCH_TIMEOUT_MS }, async ({ bench }) => {
    await bench.compare(
      bench('zod', () => ORDER.safeParse(INVALID)),
      bench('Schema.safeParse, a class', () => Schema.safeParse({
        of: Order,
        value: INVALID,
      })),
    )
  })

  test('encoding an instance', { timeout: BENCH_TIMEOUT_MS }, async ({ bench }) => {
    const order = Schema.parse({
      of: Order,
      value: VALID,
    })

    await bench.compare(
      bench('JSON round trip', () => JSON.parse(JSON.stringify(order))),
      bench('Schema.encode', () => Schema.encode({ value: order })),
    )
  })

  test('checking a function argument', { timeout: BENCH_TIMEOUT_MS }, async ({ bench }) => {
    await bench.compare(
      bench('bare', () => bare(VALID)),
      bench('Fn.Args, Schema.standard', () => Reflect.apply(checked, undefined, [VALID])),
    )
  })

})

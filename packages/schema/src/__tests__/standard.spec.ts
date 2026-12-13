import { faker } from '@faker-js/faker'
import {
  Broadcast,
  BroadcastChannel,
  Fn,
} from '@ts-foundation/core/decorators'
import { TypeFailure, ValidationFailure } from '@ts-foundation/core/exceptions'
import { TsFoundation } from '@ts-foundation/core/lifecycle'
import { MemoryBusStore } from '@ts-foundation/core/stores'
import { sleep } from '@ts-foundation/core/utils'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  Mock,
  vi,
} from 'vitest'
import { z } from 'zod'

import { Field, Schema } from '..'

const AT = '2026-01-02T03:04:05.000Z'
const SETTLE_MS = 20

class Stop {

  @Field.String()
  city: string

}

class Trip {

  @Field.String()
  name: string

  @Field.Date()
  starts_at: Date

  @Field.Array({ of: Stop })
  stops: Stop[]

}

describe('Schema.standard', () => {

  describe('happy path', () => {

    describe('when a value is valid', () => {

      it('should give it as parse does', () => {
        // Given:
        const sut = Schema.standard({ of: Trip })

        // When:
        const result = sut['~standard'].validate({
          name: 'Alps',
          starts_at: AT,
          stops: [{ city: 'Bern' }],
        })

        // Then:
        expect(result).toEqual({
          value: {
            name: 'Alps',
            starts_at: new Date(AT),
            stops: [{ city: 'Bern' }],
          },
        })
        expect('value' in result && result.value).toBeInstanceOf(Trip)
      })

      it('should take a field as of', () => {
        expect(Schema.standard({ of: Field.Int({ min: 1 }) })['~standard'].validate('3')).toEqual({ value: 3 })
      })

      it('should say what it is', () => {
        expect(Schema.standard({ of: Trip })['~standard']).toEqual(expect.objectContaining({
          vendor: 'ts-foundation',
          version: 1,
        }))
      })

    })

    describe('when its JSON Schema is asked for', () => {

      it('should give the JSON Schema of the class, as input and as output', () => {
        // Given:
        const { jsonSchema } = Schema.standard({ of: Stop })['~standard']

        // When:
        const input = jsonSchema?.input({ target: 'draft-2020-12' })

        // Then:
        expect(input).toStrictEqual({
          properties: { city: { type: 'string' } },
          required: ['city'],
          type: 'object',
        })
        expect(jsonSchema?.output({ target: 'draft-2020-12' })).toStrictEqual(input)
      })

    })

  })

  describe('error paths', () => {

    describe('when a value is invalid', () => {

      it('should give its issues with their code, by path segments', () => {
        // Given:
        const sut = Schema.standard({ of: Trip })

        // When:
        const result = sut['~standard'].validate({
          name: 7,
          starts_at: AT,
          stops: [{ city: 'Bern' }, {}],
        })

        // Then:
        expect(result).toEqual({
          issues: [
            {
              code: 'invalid_type',
              message: expect.any(String),
              path: ['name'],
            },
            {
              code: 'required',
              message: 'Required',
              path: ['stops', 1, 'city'],
            },
          ],
        })
      })

      it('should leave out the path of an issue about the value itself', () => {
        expect(Schema.standard({ of: Trip })['~standard'].validate('trip')).toEqual({
          issues: [{
            code: 'invalid_type',
            message: 'Invalid input: expected object, received string',
          }],
        })
      })

    })

    describe('when of is no field or class', () => {

      it('should throw TypeFailure', () => {
        expect(() => Reflect.apply(Schema.standard, undefined, [{ of: 'Trip' }])).toThrow(TypeFailure)
      })

    })

  })

})

describe('Schema.classOf', () => {

  it('should give the class a Schema.standard was made from', () => {
    expect(Schema.classOf({ of: Schema.standard({ of: Stop }) })).toBe(Stop)
  })

  it.each<[string, Parameters<typeof Schema.classOf>[0]['of']]>([
    ['a field', Schema.standard({ of: Field.String() })],
    ['another library\'s schema', z.string()],
  ])('should give undefined for a Standard Schema of %s', (_case, of) => {
    expect(Schema.classOf({ of })).toBeUndefined()
  })

})

describe('Schema.standard in Method.Args', () => {

  let received: Mock
  let channel: BroadcastChannel<Trip>

  beforeEach(() => {
    received = vi.fn()
    channel = Broadcast.channel<Trip>(`trips.${ faker.string.alpha(10) }`)
    TsFoundation
      .setLogger({ logger: null })
      .setStore({ bus: new MemoryBusStore() })
  })

  afterEach(async () => {
    await TsFoundation.dispose()
    TsFoundation.reset()
    vi.resetAllMocks()
  })

  it('should hand a listener a message validated into an instance', async () => {
    // Given:
    Fn.BroadcastListener({ channel })(Fn.Args({ of: [Schema.standard({ of: Trip })] })(function plan (trip: Trip): void {
      received(trip)
    }))

    await sleep(SETTLE_MS)

    // When:
    await Fn.Broadcast({ channel })(async (): Promise<Trip> => Schema.parse({
      of: Trip,
      value: {
        name: 'Alps',
        starts_at: AT,
        stops: [],
      },
    }))()

    // Then:
    await vi.waitFor(() => expect(received).toHaveBeenCalledOnce())
    expect(received.mock.calls[0]?.[0]).toBeInstanceOf(Trip)
    expect(received.mock.calls[0]?.[0].starts_at).toEqual(new Date(AT))
  })

  it('should keep a message of another shape from the listener', async () => {
    // Given:
    const sut = Fn.Args({ of: [Schema.standard({ of: Trip })] })(function plan (trip: Trip): void {
      received(trip)
    })

    // When:
    const call = (): void => Reflect.apply(sut, undefined, [{ name: 'Alps' }])

    // Then:
    expect(call).toThrow(ValidationFailure)
    expect(call).toThrow(expect.objectContaining({
      issues: [
        expect.objectContaining({ path: '[0].starts_at' }),
        expect.objectContaining({ path: '[0].stops' }),
      ],
    }))
    expect(received).not.toHaveBeenCalled()
  })

})

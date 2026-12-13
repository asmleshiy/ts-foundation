import { Method } from '@ts-foundation/core/decorators'
import { describe, expectTypeOf, it } from 'vitest'

import {
  Field,
  Schema,
  StandardSchema,
} from '..'

class Trip {

  @Field.String()
  name: string

}

describe('Schema.standard', () => {

  it('should give a Standard Schema of the type of of', () => {
    expectTypeOf(Schema.standard({ of: Trip })).toEqualTypeOf<StandardSchema<Trip>>()
    expectTypeOf(Schema.standard({ of: Field.Array({ of: Field.Int() }) })).toEqualTypeOf<StandardSchema<number[]>>()
  })

  it('should fit Method.Args for a parameter of that type', () => {
    class Trips {

      @Method.Args({ of: [Schema.standard({ of: Trip })] })
      plan (trip: Trip): string {
        return trip.name
      }

      // @ts-expect-error the entry gives a trip
      @Method.Args({ of: [Schema.standard({ of: Trip })] })
      count (trips: number): number {
        return trips
      }

    }

    expectTypeOf(Trips).toBeConstructibleWith()
  })

})

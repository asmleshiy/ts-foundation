import { describe, expectTypeOf, it } from 'vitest'

import { Fn, Method } from '..'
import { Serializer } from '../lib/method.types'

declare const dates: Serializer<Date>
declare const loadDate: () => Promise<Date>
declare const loadString: () => Promise<string>

describe('decode and encode on a shared cache', () => {

  it('should take a method whose result is its type', () => {
    class Clock {

      @Method.Instance({
        shared: {
          key: 'clock.now',
          ...dates,
        },
        ttl_ms: 1_000,
      })
      async now (): Promise<Date> {
        return new Date()
      }

    }

    expectTypeOf(Clock).toBeConstructibleWith()
    expectTypeOf(Fn.HashTable({
      shared: {
        key: 'clock.at',
        ...dates,
      },
      ttl_ms: 1_000,
    })(loadDate)).toEqualTypeOf(loadDate)
  })

  it('should reject a method whose result is another type', () => {
    class Clock {

      // @ts-expect-error decode and encode work on dates
      @Method.Instance({
        shared: {
          key: 'clock.now',
          ...dates,
        },
        ttl_ms: 1_000,
      })
      async now (): Promise<string> {
        return ''
      }

    }

    expectTypeOf(Clock).toBeConstructibleWith()

    const cached = Fn.Instance({
      shared: {
        key: 'clock.now',
        ...dates,
      },
      ttl_ms: 1_000,
    })

    // @ts-expect-error decode and encode work on dates
    cached(loadString)
  })

  it('should take any async method with a key alone', () => {
    expectTypeOf(Fn.Instance({
      shared: 'clock.now',
      ttl_ms: 1_000,
    })(loadString)).toEqualTypeOf(loadString)
    expectTypeOf(Fn.Instance({
      shared: { key: 'clock.now' },
      ttl_ms: 1_000,
    })(loadString)).toEqualTypeOf(loadString)
  })

  it('should take decode and encode together only', () => {
    Fn.Instance({
      // @ts-expect-error decode needs encode
      shared: {
        decode: dates.decode,
        key: 'clock.now',
      },
      ttl_ms: 1_000,
    })

    expectTypeOf(Fn.Instance).toBeCallableWith({
      shared: { key: 'clock.now' },
      ttl_ms: 1_000,
    })
  })

  it('should keep decode and encode to shared mode', () => {
    // @ts-expect-error only shared mode stores results
    Fn.Instance({ decode: dates.decode })

    expectTypeOf(Fn.Instance).toBeCallableWith({ ttl_ms: 1_000 })
  })

})

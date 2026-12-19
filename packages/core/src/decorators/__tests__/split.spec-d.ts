import { describe, expectTypeOf, it } from 'vitest'

import { Fn, Method } from '..'
import { Issue } from '../../exceptions'

type Event = {
  app: string
}

describe('Method.Split', () => {

  it('should accept an async method taking the entries', () => {
    class Target {

      @Method.Split<Event>({
        rejected: (entries, issue) => {
          expectTypeOf(entries).toEqualTypeOf<Event[]>()
          expectTypeOf(issue).toEqualTypeOf<Issue>()
        },
      })
      async send (events: Event[]): Promise<void> {
        await Promise.resolve(events)
      }

    }

    expectTypeOf(new Target().send([])).toEqualTypeOf<Promise<void>>()
  })

  it('should reject a method with a result', () => {
    class Target {

      // @ts-expect-error the method returns Promise<void>
      @Method.Split<Event>()
      async send (events: Event[]): Promise<number> {
        return events.length
      }

    }

    expectTypeOf(Target).toBeConstructibleWith()
  })

  it('should reject a method whose entries are of another type', () => {
    class Target {

      // @ts-expect-error the entries are Event[]
      @Method.Split<Event>()
      async send (entries: number[]): Promise<void> {
        await Promise.resolve(entries)
      }

    }

    expectTypeOf(Target).toBeConstructibleWith()
  })

  it('should take one filter only', () => {
    // @ts-expect-error where and where_not together
    Method.Split<Event>({ where: [Error], where_not: [Error] })

    // @ts-expect-error retry takes one filter too
    Method.Split<Event>({ retry: { if: () => true, where: [Error] } })
  })

  it('should take rejected of the entries\' type', () => {
    // @ts-expect-error rejected takes Event[]
    Method.Split<Event>({ rejected: (entries: number[]) => entries })
  })

})

describe('Fn.Split', () => {

  it('should return a wrapper of the function\'s type', () => {
    const send = async (events: Event[]): Promise<void> => {
      await Promise.resolve(events)
    }

    expectTypeOf(Fn.Split<Event>()(send)).toEqualTypeOf(send)
  })

})

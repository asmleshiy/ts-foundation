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

import { Fn } from '..'
import { TypeFailure } from '../../exceptions'
import { TsFoundation } from '../../lifecycle'

type Load = (id: string) => Promise<string>

describe('Fn.compose', () => {

  let body: Mock
  let order: string[]
  let id: string
  let value: string

  const load: Load = async function load (key: string): Promise<string> {
    order.push('fn')

    return body(key)
  }

  const tracing = (label: string) => (fn: Load): Load => async (key: string): Promise<string> => {
    order.push(label)

    return fn(key)
  }

  beforeEach(() => {
    vi.useFakeTimers()
    body = vi.fn()
    order = []
    id = faker.string.uuid()
    value = faker.string.alpha(10)
    body.mockResolvedValue(value)
  })

  afterEach(async () => {
    await TsFoundation.dispose()
    vi.useRealTimers()
    vi.resetAllMocks()
  })

  describe('happy path', () => {

    describe('when wrappers are composed', () => {

      it('should run the first wrapper outermost', async () => {
        // Given:
        const sut = Fn.compose(tracing('first'), tracing('second'), load)

        // When:
        await sut(id)

        // Then:
        expect(order).toEqual(['first', 'second', 'fn'])
      })

      it('should pass the arguments through and resolve to the result', async () => {
        // Given:
        const sut = Fn.compose(tracing('first'), load)

        // When:
        const result = await sut(id)

        // Then:
        expect(result).toBe(value)
        expect(body).toHaveBeenCalledExactlyOnceWith(id)
      })

      it('should match the same wrappers nested by hand', async () => {
        // Given:
        body.mockRejectedValue(new Error(faker.lorem.sentence()))

        const sut = Fn.compose(
          Fn.TryCatch({ resolve: () => value }),
          Fn.Retry({
            count: 1,
            delay_ms: 0,
          }),
          load,
        )

        // When:
        const result = sut(id)

        await vi.advanceTimersByTimeAsync(0)

        // Then:
        await expect(result).resolves.toBe(value)
        expect(body).toHaveBeenCalledTimes(2)
      })

      it('should keep the function\'s name through the Fn wrappers', () => {
        // When:
        const sut = Fn.compose(Fn.Retry(), Fn.Timeout({ timeout_ms: 1_000 }), load)

        // Then:
        expect(sut.name).toBe('load')
      })

    })

    describe('when the wrappers are bound to a scope', () => {

      it('should be Fn.compose itself', () => {
        expect(TsFoundation.newScope({ name: faker.string.alpha(8) }).Fn.compose).toBe(Fn.compose)
      })

    })

  })

  describe('error paths', () => {

    describe('when the arguments are not wrappers then a function', () => {

      it.each<[string, unknown[]]>([
        ['no wrapper', [async (): Promise<void> => undefined]],
        ['a wrapper that is not a function', [{}, async (): Promise<void> => undefined]],
        ['a last argument that is not a function', [Fn.Retry(), 'load']],
        ['no argument', []],
      ])('should throw TypeFailure for %s', (_case, args) => {
        // @ts-expect-error the arguments are checked at runtime too
        expect(() => Fn.compose(...args)).toThrow(TypeFailure)
      })

    })

  })

})

import { faker } from '@faker-js/faker'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  Mock,
  MockInstance,
  vi,
} from 'vitest'

import { Fn, Method } from '..'
import { TypeFailure } from '../../exceptions'

import { contextOf } from './context'

type Run = (this: object, value: string) => Promise<string>

const DELAY_MS = faker.number.int({
  min: 10,
  max: 1_000,
})
const MAX_DELAY_MS = 2 * DELAY_MS
const MIDDLE_MS = Math.round(1.5 * DELAY_MS)

describe('Method.Delay', () => {

  let calls: Mock
  let value: string

  class Target {

    @Method.Delay({ delay_ms: DELAY_MS })
    async delayed (input: string): Promise<string> {
      calls(this, input)

      return input
    }

    @Method.Delay()
    async noArgs (input: string): Promise<string> {
      calls(this, input)

      return input
    }

    @Method.Delay({ delay_ms: 0 })
    async zero (input: string): Promise<string> {
      calls(this, input)

      return input
    }

    @Method.Delay({ delay_ms: -DELAY_MS })
    async negative (input: string): Promise<string> {
      calls(this, input)

      return input
    }

    @Method.Delay({
      delay_ms: DELAY_MS,
      max_delay_ms: MAX_DELAY_MS,
    })
    async ranged (input: string): Promise<string> {
      calls(this, input)

      return input
    }

  }

  beforeEach(() => {
    vi.useFakeTimers()
    calls = vi.fn()
    value = faker.string.alpha(10)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.resetAllMocks()
  })

  describe('when delay_ms is positive', () => {

    it('should NOT run the method before delay_ms', async () => {
      // Given:
      const target = new Target()

      // When:
      void target.delayed(value)
      await vi.advanceTimersByTimeAsync(DELAY_MS - 1)

      // Then:
      expect(calls).not.toHaveBeenCalled()
    })

    it('should run the method with its arguments and this after delay_ms', async () => {
      // Given:
      const target = new Target()

      // When:
      const sut = target.delayed(value)

      await vi.advanceTimersByTimeAsync(DELAY_MS)

      // Then:
      await expect(sut).resolves.toBe(value)
      expect(calls).toHaveBeenCalledWith(target, value)
    })

  })

  describe('when delay_ms is missing, zero or negative', () => {

    it.each(['noArgs', 'zero', 'negative'] as const)('should run %s without waiting', async method => {
      // Given:
      const target = new Target()

      // When:
      const sut = target[method](value)

      // Then:
      expect(calls).toHaveBeenCalledWith(target, value)
      await expect(sut).resolves.toBe(value)
    })

  })

  describe('when max_delay_ms is given', () => {

    let random: MockInstance<() => number>

    beforeEach(() => {
      random = vi.spyOn(Math, 'random').mockReturnValue(0.5)
    })

    afterEach(() => {
      vi.restoreAllMocks()
    })

    it('should NOT run the method before the random wait in the range', async () => {
      // Given:
      const target = new Target()

      // When:
      void target.ranged(value)
      await vi.advanceTimersByTimeAsync(MIDDLE_MS - 1)

      // Then:
      expect(calls).not.toHaveBeenCalled()
    })

    it('should run the method after the random wait in the range', async () => {
      // Given:
      const target = new Target()

      // When:
      const sut = target.ranged(value)

      await vi.advanceTimersByTimeAsync(MIDDLE_MS)

      // Then:
      await expect(sut).resolves.toBe(value)
      expect(calls).toHaveBeenCalledWith(target, value)
    })

    it('should wait delay_ms at the lowest random value', async () => {
      // Given:
      random.mockReturnValue(0)
      const target = new Target()

      // When:
      const sut = target.ranged(value)

      await vi.advanceTimersByTimeAsync(DELAY_MS)

      // Then:
      await expect(sut).resolves.toBe(value)
    })

    it('should draw a new wait for each call', async () => {
      // Given:
      const target = new Target()

      // When:
      await Promise.all([
        target.ranged(value),
        target.ranged(value),
        vi.advanceTimersByTimeAsync(MIDDLE_MS),
      ])

      // Then:
      expect(random).toHaveBeenCalledTimes(2)
    })

  })

  describe('when the args are invalid', () => {

    it.each<[string, unknown]>([
      ['a delay_ms that is no number', { delay_ms: '100' }],
      ['a delay_ms that is not finite', { delay_ms: Number.POSITIVE_INFINITY }],
      ['a max_delay_ms that is NaN', {
        delay_ms: 100,
        max_delay_ms: Number.NaN,
      }],
      ['a max_delay_ms below delay_ms', {
        delay_ms: 100,
        max_delay_ms: 50,
      }],
      ['a max_delay_ms below a missing delay_ms', { max_delay_ms: -1 }],
    ])('should throw TypeFailure for %s', (_case, args) => {
      expect(() => Reflect.apply(Method.Delay, undefined, [args])).toThrow(TypeFailure)
      expect(() => Reflect.apply(Fn.Delay, undefined, [args])).toThrow(TypeFailure)
    })

  })

  it('should keep the method name', () => {
    expect(new Target().delayed.name).toBe('delayed')
  })

  describe('when used as a standard decorator', () => {

    let sut: Run

    let owner: object

    beforeEach(() => {
      owner = {}

      const run: Run = async function (this: object, input: string) {
        calls(this, input)

        return input
      }

      sut = Method.Delay({ delay_ms: DELAY_MS })(run, contextOf('run', run))
    })

    it('should run the method after delay_ms', async () => {
      // When:
      const result = sut.call(owner, value)

      await vi.advanceTimersByTimeAsync(DELAY_MS)

      // Then:
      await expect(result).resolves.toBe(value)
      expect(calls).toHaveBeenCalledWith(owner, value)
    })

    it('should keep the method name', () => {
      expect(sut.name).toBe('run')
    })

  })

})

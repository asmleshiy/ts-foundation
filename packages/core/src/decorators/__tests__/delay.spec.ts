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

import { Method } from '..'

import { contextOf } from './context'

type Run = (this: object, value: string) => Promise<string>

const DELAY_MS = faker.number.int({
  min: 10,
  max: 1_000,
})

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

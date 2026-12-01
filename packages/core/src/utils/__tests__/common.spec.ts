import { faker } from '@faker-js/faker'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import {
  chunk,
  isNil,
  round,
  sleep,
} from '..'
import { TypeFailure } from '../../exceptions'

describe(isNil.name, () => {

  it.each([null, undefined])('should return true for %s', value => {
    expect(isNil(value)).toBe(true)
  })

  it.each([0, '', false, Number.NaN, {}, []])('should return false for %j', value => {
    expect(isNil(value)).toBe(false)
  })

})

describe(sleep.name, () => {

  let ms: number
  let onResolve: () => void

  beforeEach(() => {
    vi.useFakeTimers()
    ms = faker.number.int({ min: 2, max: 10_000 })
    onResolve = vi.fn()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.resetAllMocks()
  })

  it('should resolve once the delay elapsed', async () => {
    // Given: a pending sleep
    void sleep(ms).then(onResolve)

    // When: the whole delay passes
    await vi.advanceTimersByTimeAsync(ms)

    // Then: the sleep is resolved
    expect(onResolve).toHaveBeenCalledOnce()
  })

  it('should NOT resolve before the delay elapsed', async () => {
    // Given: a pending sleep
    void sleep(ms).then(onResolve)

    // When: less than the delay passes
    await vi.advanceTimersByTimeAsync(ms - 1)

    // Then: the sleep is still pending
    expect(onResolve).not.toHaveBeenCalled()
  })

})

describe(chunk.name, () => {

  it('should split an array into slices of the size, the last one shorter', () => {
    // Given:
    const array = faker.helpers.multiple(() => faker.number.int(), { count: 5 })

    // Then:
    expect(chunk(array, 2)).toEqual([array.slice(0, 2), array.slice(2, 4), array.slice(4)])
  })

  it('should return one slice when the size covers the array', () => {
    // Given:
    const array = [faker.string.alpha(), faker.string.alpha()]

    // Then:
    expect(chunk(array, 10)).toEqual([array])
  })

  it('should return no slice for an empty array', () => {
    expect(chunk([], 3)).toEqual([])
  })

  it('should NOT change the array or share it with a slice', () => {
    // Given: a frozen array
    const array: readonly number[] = Object.freeze([faker.number.int(), faker.number.int()])

    // When:
    const [slice] = chunk(array, 2)

    // Then:
    expect(slice).toEqual(array)
    expect(slice).not.toBe(array)
  })

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])('should throw TypeFailure for the size %d', size => {
    expect(() => chunk([faker.number.int()], size)).toThrow(TypeFailure)
  })

})

describe(round.name, () => {

  it.each([
    [1.005, 2, 1.01],
    [1.004, 2, 1],
    [2.5, 0, 3],
    [-2.5, 0, -3],
    [-1.005, 2, -1.01],
    [1234.5678, 1, 1234.6],
    [0.1 + 0.2, 2, 0.3],
    [5e-7, 6, 0.000001],
    [1e21, 2, 1e21],
    [42, 0, 42],
  ])('should round %d to %d decimals as %d', (value, digits, expected) => {
    expect(round(value, digits)).toBe(expected)
  })

  it.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -0])('should return %d as it is', value => {
    expect(round(value, 2)).toBe(value)
  })

  it('should return a value too large to shift as it is', () => {
    expect(round(1e300, 100)).toBe(1e300)
  })

  it.each([-1, 101, 1.5, Number.NaN])('should throw TypeFailure for the digits %d', digits => {
    expect(() => round(faker.number.float(), digits)).toThrow(TypeFailure)
  })

})

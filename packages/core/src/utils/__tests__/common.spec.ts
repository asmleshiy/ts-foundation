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
  inRange,
  isNil,
  isNilOrEmpty,
  isTrue,
  sleep,
} from '..'

describe(isNil.name, () => {

  it.each([null, undefined])('should return true for %s', value => {
    expect(isNil(value)).toBe(true)
  })

  it.each([0, '', false, Number.NaN, {}, []])('should return false for %j', value => {
    expect(isNil(value)).toBe(false)
  })

})

describe(isTrue.name, () => {

  it.each([
    true,
    'true',
    'TRUE',
    '1',
    'on',
    'yes',
    'ok',
    1,
    -1,
    {},
    new Date(),
  ])('should return true for %j', value => {
    expect(isTrue(value)).toBe(true)
  })

  it.each([
    false,
    'false',
    '0',
    'off',
    '',
    0,
    Number.NaN,
    null,
    undefined,
    new Date(Number.NaN),
  ])('should return false for %j', value => {
    expect(isTrue(value)).toBe(false)
  })

})

describe(inRange.name, () => {

  it.each([
    [0, 0, 10, true],
    [9, 0, 10, true],
    [10, 0, 10, false],
    [-1, 0, 10, false],
  ])('should check %d in [%d, %d) as %s', (value, min, max, expected) => {
    expect(inRange(value, min, max)).toBe(expected)
  })

})

describe(isNilOrEmpty.name, () => {

  it.each([null, undefined])('should return true for %s', value => {
    expect(isNilOrEmpty(value)).toBe(true)
  })

  it('should return true for an empty array', () => {
    expect(isNilOrEmpty([])).toBe(true)
  })

  it('should return false for a non-empty readonly array', () => {
    // Given: a frozen array
    const array: readonly string[] = Object.freeze([faker.string.alpha()])

    // Then:
    expect(isNilOrEmpty(array)).toBe(false)
  })

  it('should return false for a non-empty array', () => {
    expect(isNilOrEmpty([faker.string.alpha()])).toBe(false)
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

import { faker } from '@faker-js/faker'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import { Method } from '..'
import { OperationAbortedIssue, OperationThrottledIssue } from '../../exceptions'

type Deferred<T> = {
  promise: Promise<T>
  resolve: (value: T) => void
}

const deferred = <T> (): Deferred<T> => {
  let resolve: (value: T) => void = () => {}
  const promise = new Promise<T>(res => { resolve = res })

  return { promise, resolve }
}

describe('Method.Single', () => {

  class Service {

    constructor (readonly call: () => Promise<string>) {}

    @Method.Single()
    run () {
      return this.call()
    }

    @Method.Single({ error: true })
    runOrThrow () {
      return this.call()
    }

  }

  let sut: Service

  let gate: Deferred<string>
  let value: string

  beforeEach(() => {
    gate = deferred<string>()
    value = faker.string.uuid()
    sut = new Service(vi.fn(() => gate.promise))
  })

  afterEach(() => {
    vi.resetAllMocks()
  })

  it('should skip a call made while the previous one is running', async () => {
    // Given: a call in flight
    const first = sut.run()

    // When: a second call is made before the first settles
    const second = sut.run()

    gate.resolve(value)

    // Then: only the first call reaches the method
    await expect(first).resolves.toBe(value)
    await expect(second).resolves.toBeUndefined()
    expect(sut.call).toHaveBeenCalledOnce()
  })

  it('should run again once the previous call settled', async () => {
    // Given: a call that already finished
    gate.resolve(value)
    await sut.run()

    // When: another call is made
    await sut.run()

    // Then: both calls reached the method
    expect(sut.call).toHaveBeenCalledTimes(2)
  })

  it('should reject an overlapping call with OperationAbortedIssue when error is enabled', async () => {
    // Given: a call in flight
    const first = sut.runOrThrow()

    // When: a second call is made before the first settles
    const second = sut.runOrThrow()

    gate.resolve(value)

    // Then: the overlapping call is rejected
    await expect(second).rejects.toBeInstanceOf(OperationAbortedIssue)
    await expect(first).resolves.toBe(value)
  })

})

describe('Method.Retry', () => {

  const count = 2

  class Service {

    constructor (readonly call: () => Promise<string>) {}

    @Method.Retry({ count, delay_ms: 0 })
    run () {
      return this.call()
    }

  }

  let sut: Service

  let value: string

  beforeEach(() => {
    value = faker.string.uuid()
  })

  afterEach(() => {
    vi.resetAllMocks()
  })

  it('should resolve once a retry succeeds', async () => {
    // Given: a call failing `count` times before succeeding
    sut = new Service(vi.fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error(faker.lorem.word()))
      .mockRejectedValueOnce(new Error(faker.lorem.word()))
      .mockResolvedValue(value))

    // When:
    const result = await sut.run()

    // Then: the value of the successful attempt is returned
    expect(result).toBe(value)
    expect(sut.call).toHaveBeenCalledTimes(count + 1)
  })

  it('should reject with the last error after all attempts failed', async () => {
    // Given: a call that always fails
    const error = new Error(faker.lorem.sentence())

    sut = new Service(vi.fn<() => Promise<string>>().mockRejectedValue(error))

    // When/Then: the first attempt plus `count` retries all fail
    await expect(sut.run()).rejects.toBe(error)
    expect(sut.call).toHaveBeenCalledTimes(count + 1)
  })

})

describe('Method.Throttle', () => {

  const timeout_ms = 100

  class Service {

    constructor (readonly call: () => Promise<string>) {}

    @Method.Throttle({ limit: 1, timeout_ms: 0 })
    run () {
      return this.call()
    }

    @Method.Throttle({ limit: 1, timeout_ms })
    runWithTimeout () {
      return this.call()
    }

  }

  let sut: Service

  let gate: Deferred<string>
  let value: string

  beforeEach(() => {
    vi.useFakeTimers()
    gate = deferred<string>()
    value = faker.string.uuid()
    sut = new Service(vi.fn(() => gate.promise))
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.resetAllMocks()
  })

  it('should let a call through once a slot frees up within the timeout', async () => {
    // Given: the single slot is taken
    const first = sut.runWithTimeout()
    const second = sut.runWithTimeout()

    // When: the slot frees before the timeout passes
    gate.resolve(value)
    await vi.advanceTimersByTimeAsync(timeout_ms)

    // Then: the waiting call runs too
    await expect(second).resolves.toBe(value)
    await expect(first).resolves.toBe(value)
    expect(sut.call).toHaveBeenCalledTimes(2)
  })

  it('should reject with OperationThrottledIssue when over the limit', async () => {
    // Given: the single slot is taken
    const first = sut.run()

    // When: another call is made
    const second = sut.run()

    // Then: it is rejected without reaching the method
    await expect(second).rejects.toBeInstanceOf(OperationThrottledIssue)
    expect(sut.call).toHaveBeenCalledOnce()

    gate.resolve(value)
    await first
  })

})

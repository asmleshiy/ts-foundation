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

import { Fn, Method } from '..'
import { OperationCanceledIssue } from '../../exceptions'
import { TsFoundation } from '../../lifecycle'

type Options = {
  id: string
}

const DELAY_MS = 1_000

describe('call context', () => {

  let body: Mock
  let error: Error
  let controller: AbortController

  class Target {

    @Method.Instance()
    @Method.Retry({
      count: 2,
      delay_ms: DELAY_MS,
    })
    async load (signal?: AbortSignal): Promise<string> {
      return body(signal)
    }

    @Method.HashTable()
    async find (options: Options): Promise<string> {
      return body(options)
    }

  }

  beforeEach(() => {
    vi.useFakeTimers()
    body = vi.fn()
    error = new Error(faker.lorem.sentence())
    controller = new AbortController()
  })

  afterEach(async () => {
    await TsFoundation.dispose()
    vi.useRealTimers()
    vi.resetAllMocks()
  })

  describe('when decorators are stacked under a shared run', () => {

    it('should pass the run\'s signal to the method', async () => {
      // Given:
      body.mockResolvedValue(faker.string.alpha(10))

      // When:
      await new Target().load(controller.signal)

      // Then:
      expect(body).toHaveBeenCalledExactlyOnceWith(expect.any(AbortSignal))
      expect(body).not.toHaveBeenCalledWith(controller.signal)
    })

    it('should stop the decorator below once the only caller aborts', async () => {
      // Given:
      body.mockRejectedValue(error)

      const sut = new Target().load(controller.signal)
      const canceled = expect(sut).rejects.toBeInstanceOf(OperationCanceledIssue)

      await vi.advanceTimersByTimeAsync(0)

      // When:
      controller.abort()
      await vi.advanceTimersByTimeAsync(3 * DELAY_MS)

      // Then:
      await canceled
      expect(body).toHaveBeenCalledOnce()
    })

  })

  describe('when a plain function sits between two wrappers', () => {

    it('should rebuild the context below it from the arguments', async () => {
      // Given:
      body.mockRejectedValue(error)

      const retried = Fn.Retry({
        count: 2,
        delay_ms: DELAY_MS,
      })(async (signal: AbortSignal): Promise<string> => body(signal))
      const between = async (signal: AbortSignal): Promise<string> => retried(signal)
      const sut = Fn.Instance()(between)
      const call = sut(controller.signal)
      const canceled = expect(call).rejects.toBeInstanceOf(OperationCanceledIssue)

      await vi.advanceTimersByTimeAsync(0)

      // When:
      controller.abort()
      await vi.advanceTimersByTimeAsync(3 * DELAY_MS)

      // Then:
      await canceled
      expect(body).toHaveBeenCalledOnce()
    })

  })

  describe('when the arguments hold no signal', () => {

    it('should pass them to the method unchanged', async () => {
      // Given:
      const options: Options = { id: faker.string.uuid() }

      body.mockResolvedValue(faker.string.alpha(10))

      // When:
      await new Target().find(options)

      // Then:
      expect(body.mock.calls[0]?.[0]).toBe(options)
    })

  })

  describe('when the arguments hold the call\'s own signal', () => {

    it('should pass them to the method unchanged', async () => {
      // Given:
      const options = {
        id: faker.string.uuid(),
        signal: controller.signal,
      }
      const sut = Fn.Retry()(async (held: typeof options): Promise<string> => body(held))

      body.mockResolvedValue(faker.string.alpha(10))

      // When:
      await sut(options)

      // Then:
      expect(body.mock.calls[0]?.[0]).toBe(options)
    })

  })

})

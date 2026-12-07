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
import {
  OperationCanceledIssue,
  OperationThrottledIssue,
  TypeFailure,
} from '../../exceptions'
import { TsFoundation } from '../../lifecycle'
import { ConcurrencyArgs } from '../lib/method.types'

import { contextOf } from './context'

type Run = (this: object, value: string) => Promise<string>

const LIMIT = 2
const TIMEOUT_MS = 300

describe('Method.Concurrency', () => {

  let calls: Mock
  let value: string
  let error: Error
  let gate: Promise<void>
  let release: () => void

  const createTarget = () => {

    class Target {

      @Method.Concurrency({ limit: LIMIT })
      async run (input: string): Promise<string> {
        calls(input)
        await gate

        return input
      }

      @Method.Concurrency({
        limit: 1,
        timeout_ms: TIMEOUT_MS,
      })
      async bounded (input: string): Promise<string> {
        calls(input)
        await gate

        return input
      }

      @Method.Concurrency({
        limit: 1,
        timeout_ms: 0,
      })
      async noWait (input: string): Promise<string> {
        calls(input)
        await gate

        return input
      }

      @Method.Concurrency({
        by: (account: string) => account,
        limit: 1,
      })
      async grouped (account: string, input: string): Promise<string> {
        calls(account, input)
        await gate

        return input
      }

      @Method.Concurrency({ limit: 1 })
      async fail (input: string): Promise<string> {
        calls(input)
        await gate

        throw error
      }

    }

    return Target
  }

  let Target: ReturnType<typeof createTarget>

  const flush = (): Promise<unknown> => vi.advanceTimersByTimeAsync(0)

  const fire = (call: Promise<unknown>): void => {
    call.catch(() => undefined)
  }

  beforeEach(() => {
    vi.useFakeTimers()
    calls = vi.fn()
    value = faker.string.alpha(10)
    error = new Error(faker.lorem.word())
    gate = new Promise(resolve => { release = resolve })
    Target = createTarget()
  })

  afterEach(async () => {
    release()
    await TsFoundation.dispose()
    vi.useRealTimers()
    vi.resetAllMocks()
  })

  describe('happy path', () => {

    describe('when under the limit', () => {

      it('should run up to limit calls at once', async () => {
        // Given:
        const target = new Target()

        // When:
        fire(target.run('a'))
        fire(target.run('b'))
        await flush()

        // Then:
        expect(calls.mock.calls).toEqual([['a'], ['b']])
      })

    })

    describe('when limit calls run', () => {

      it('should queue the next call until a running call settles', async () => {
        // Given: two calls running
        const target = new Target()
        const running = Promise.all([target.run('a'), target.run('b')])

        // When:
        const sut = target.run(value)

        await flush()

        // Then: queued while a and b run
        expect(calls).not.toHaveBeenCalledWith(value)

        release()
        await expect(running).resolves.toEqual(['a', 'b'])
        await expect(sut).resolves.toBe(value)
      })

      it('should start queued calls in call order', async () => {
        // Given: both slots taken
        const target = new Target()
        const running = Promise.all([target.run('a'), target.run('b')])

        // When:
        const queued = Promise.all([target.run('c'), target.run('d'), target.run('e')])

        await flush()
        release()
        await Promise.all([running, queued])

        // Then:
        expect(calls.mock.calls).toEqual([['a'], ['b'], ['c'], ['d'], ['e']])
      })

      it('should share the slots across instances', async () => {
        // Given: two calls running on instance a
        fire(new Target().run('a'))
        fire(new Target().run('b'))

        // When:
        fire(new Target().run(value))
        await flush()

        // Then:
        expect(calls).not.toHaveBeenCalledWith(value)
      })

      it('should wait without a time limit when timeout_ms is not given', async () => {
        // Given: two calls running
        const target = new Target()

        fire(target.run('a'))
        fire(target.run('b'))

        // When:
        const sut = target.run(value)

        await vi.advanceTimersByTimeAsync(60_000)
        release()

        // Then:
        await expect(sut).resolves.toBe(value)
      })

    })

    describe('when by is given', () => {

      it('should keep slots per group', async () => {
        // Given: group a's slot is taken
        const target = new Target()

        fire(target.grouped('a', 'first'))

        // When:
        fire(target.grouped('b', value))
        await flush()

        // Then:
        expect(calls).toHaveBeenCalledWith('b', value)
      })

      it('should queue a call while the slot of its group is taken', async () => {
        // Given: group a's slot is taken
        const target = new Target()
        const running = target.grouped('a', 'first')

        // When:
        const sut = target.grouped('a', value)

        await flush()

        // Then:
        expect(calls).not.toHaveBeenCalledWith('a', value)

        release()
        await running
        await expect(sut).resolves.toBe(value)
      })

    })

  })

  describe('edge cases', () => {

    describe('when the call gets no slot within timeout_ms', () => {

      it('should throw OperationThrottledIssue without running', async () => {
        // Given: the slot is taken
        const target = new Target()

        fire(target.bounded('a'))

        // When:
        const sut = target.bounded(value)
        const settled = expect(sut).rejects.toBeInstanceOf(OperationThrottledIssue)

        await vi.advanceTimersByTimeAsync(TIMEOUT_MS)

        // Then:
        await settled
        expect(calls).not.toHaveBeenCalledWith(value)
      })

      it('should throw at once with timeout_ms: 0', async () => {
        // Given: the slot is taken
        const target = new Target()

        fire(target.noWait('a'))

        // When:
        const sut = target.noWait(value)

        // Then:
        await expect(sut).rejects.toBeInstanceOf(OperationThrottledIssue)
      })

    })

    describe('when TsFoundation.dispose is called', () => {

      it('should cancel queued calls and let the running ones finish', async () => {
        // Given: two calls running, one queued
        const target = new Target()
        const running = Promise.all([target.run('a'), target.run('b')])
        const canceled = expect(target.run(value)).rejects.toBeInstanceOf(OperationCanceledIssue)

        await flush()

        // When:
        await TsFoundation.dispose()

        // Then:
        await canceled
        release()
        await expect(running).resolves.toEqual(['a', 'b'])
        expect(calls).not.toHaveBeenCalledWith(value)
      })

      it('should cancel the queued calls of every group', async () => {
        // Given: a call queued in groups a and b
        const target = new Target()

        fire(target.grouped('a', 'first'))
        fire(target.grouped('b', 'first'))

        const canceled = Promise.all([
          expect(target.grouped('a', value)).rejects.toBeInstanceOf(OperationCanceledIssue),
          expect(target.grouped('b', value)).rejects.toBeInstanceOf(OperationCanceledIssue),
        ])

        await flush()

        // When:
        await TsFoundation.dispose()

        // Then:
        await canceled
      })

    })

    it('should keep the method name', () => {
      expect(new Target().run.name).toBe('run')
    })

  })

  describe('error paths', () => {

    describe('when the method throws', () => {

      it('should free the slot for the next call', async () => {
        // Given: a failing call holds the slot, another waits
        const target = new Target()
        const failed = expect(target.fail('a')).rejects.toBe(error)
        const sut = target.fail(value)

        fire(sut)

        // When:
        release()
        await failed

        // Then:
        await expect(sut).rejects.toBe(error)
        expect(calls).toHaveBeenCalledWith(value)
      })

    })

    describe('when by returns no string', () => {

      it('should reject with TypeFailure without running', async () => {
        // Given:
        class Numbered {

          @Method.Concurrency({
            by: (id: number) => id as unknown as string,
            limit: 1,
          })
          async run (id: number): Promise<number> {
            calls(id)

            return id
          }

        }

        // When:
        const sut = new Numbered().run(faker.number.int())

        // Then:
        await expect(sut).rejects.toBeInstanceOf(TypeFailure)
        expect(calls).not.toHaveBeenCalled()
      })

    })

    describe('when the args are invalid', () => {

      /**
       * Args the types reject, passed past them to check the runtime guard.
       */
      it.each<[string, Partial<ConcurrencyArgs> | undefined]>([
        ['no args', undefined],
        ['no limit', {}],
        ['a limit of 0', { limit: 0 }],
        ['a negative timeout_ms', {
          limit: 1,
          timeout_ms: -1,
        }],
        ['a by that is not a function', {
          by: 'id' as unknown as ConcurrencyArgs['by'],
          limit: 1,
        }],
      ])('should throw TypeFailure for %s', (_name, args) => {
        expect(() => Reflect.apply(Method.Concurrency, undefined, [args])).toThrow(TypeFailure)
      })

    })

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

      sut = Method.Concurrency({ limit: 1 })(run, contextOf('run', run))
    })

    it('should run the call with this and its arguments', async () => {
      // When:
      const result = await sut.call(owner, value)

      // Then:
      expect(result).toBe(value)
      expect(calls).toHaveBeenCalledExactlyOnceWith(owner, value)
    })

  })

  describe('Fn.Concurrency', () => {

    it('should keep its own slots per wrapper', async () => {
      // Given: one wrapper's slot is taken
      const load = async (input: string): Promise<string> => {
        calls(input)
        await gate

        return input
      }
      const first = Fn.Concurrency({ limit: 1 })(load)
      const second = Fn.Concurrency({ limit: 1 })(load)

      fire(first('a'))

      // When:
      fire(second(value))
      await flush()

      // Then:
      expect(calls).toHaveBeenCalledWith(value)
    })

  })

})

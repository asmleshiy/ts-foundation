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
  StoreFailure,
  TypeFailure,
} from '../../exceptions'
import { TsFoundation } from '../../lifecycle'
import { MemoryLockStore } from '../../stores'
import { sleep } from '../../utils'

const EVERY_MS = 900
const LONG_RUN_MS = 2_500

describe('Method.Interval({ shared })', () => {

  let body: Mock
  let log: Mock
  let lock: MemoryLockStore
  let shared: string

  /**
   * One process: a wrapper of its own, sharing only the lock store.
   */
  const processOf = (name: string, run: () => Promise<void> = async () => body(name)): () => Promise<void> =>
    Fn.Interval({
      every_ms: EVERY_MS,
      shared,
    })(run)

  beforeEach(() => {
    vi.useFakeTimers()
    body = vi.fn()
    log = vi.fn()
    lock = new MemoryLockStore()
    shared = `sweep.${ faker.string.alpha(8) }`
    TsFoundation
      .setLogger({ logger: { log } })
      .setStore({ lock })
  })

  afterEach(async () => {
    const disposed = TsFoundation.dispose()

    await vi.runOnlyPendingTimersAsync()
    await disposed
    TsFoundation.reset()
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.resetAllMocks()
  })

  describe('happy path', () => {

    describe('when several processes run it', () => {

      it('should run once per period across them', async () => {
        // Given:
        processOf('a')
        processOf('b')

        // When:
        await vi.advanceTimersByTimeAsync(3 * EVERY_MS)

        // Then:
        expect(body).toHaveBeenCalledTimes(3)
      })

      it('should lock { name: shared } for every_ms', async () => {
        // Given:
        const acquire = vi.spyOn(lock, 'acquire')

        processOf('a')

        // When:
        await vi.advanceTimersByTimeAsync(EVERY_MS)

        // Then:
        expect(acquire).toHaveBeenCalledExactlyOnceWith({
          key: { name: shared },
          ttl_ms: EVERY_MS,
        })
      })

    })

    describe('when the process that ran stops', () => {

      it('should let another one run the next period', async () => {
        // Given:
        const first = processOf('a')

        processOf('b')

        await vi.advanceTimersByTimeAsync(EVERY_MS)

        const ran = body.mock.calls.length

        // When:
        await TsFoundation.dispose(first)
        await vi.advanceTimersByTimeAsync(EVERY_MS)

        // Then:
        expect(ran).toBe(1)
        expect(body).toHaveBeenCalledTimes(2)
      })

    })

  })

  describe('edge cases', () => {

    describe('when a run outlasts every_ms', () => {

      it('should keep the lock until it settles', async () => {
        // Given:
        processOf('a', async () => {
          body('a')
          await sleep(LONG_RUN_MS)
        })
        processOf('b')

        // When:
        await vi.advanceTimersByTimeAsync(EVERY_MS + LONG_RUN_MS)

        // Then:
        expect(body).toHaveBeenCalledExactlyOnceWith('a')
      })

      it('should stop renewing once it settles', async () => {
        // Given:
        const extend = vi.spyOn(lock, 'extend')

        processOf('a', async () => {
          body('a')
          await sleep(LONG_RUN_MS)
        })

        await vi.advanceTimersByTimeAsync(EVERY_MS + LONG_RUN_MS)

        const renewed = extend.mock.calls.length

        // When:
        await vi.advanceTimersByTimeAsync(EVERY_MS - 1)

        // Then:
        expect(renewed).toBeGreaterThan(0)
        expect(extend).toHaveBeenCalledTimes(renewed)
      })

    })

    describe('when a renewal is in flight as the run settles', () => {

      it('should not renew again once it answers', async () => {
        // Given:
        const extend = lock.extend.bind(lock)
        const renewals = vi.spyOn(lock, 'extend').mockImplementation(async args => {
          await sleep(EVERY_MS / 3)

          return extend(args)
        })

        processOf('a', async () => {
          await sleep(EVERY_MS / 2)
        })

        // When:
        await vi.advanceTimersByTimeAsync(EVERY_MS + EVERY_MS)

        // Then:
        expect(renewals).toHaveBeenCalledOnce()
      })

    })

    describe('when timers are pending', () => {

      it('should not let the renewal keep the process alive', async () => {
        // Given:
        const schedule = vi.spyOn(globalThis, 'setTimeout')

        processOf('a', async () => {
          await sleep(LONG_RUN_MS)
        })

        // When:
        await vi.advanceTimersByTimeAsync(EVERY_MS + 1)

        // Then:
        expect(schedule.mock.results.map(({ value }) => value.hasRef())).toEqual([false, false, true])
      })

    })

    describe('when the lock is lost while running', () => {

      it('should stop renewing it', async () => {
        // Given:
        const extend = vi.spyOn(lock, 'extend').mockResolvedValue(false)

        processOf('a', async () => {
          await sleep(LONG_RUN_MS)
        })

        // When:
        await vi.advanceTimersByTimeAsync(EVERY_MS + LONG_RUN_MS)

        // Then:
        expect(extend).toHaveBeenCalledOnce()
      })

    })

  })

  describe('error paths', () => {

    describe('when no lock store is set', () => {

      it('should skip the run and report TypeFailure', async () => {
        // Given:
        TsFoundation.setStore({ lock: undefined })
        processOf('a')

        // When:
        await vi.advanceTimersByTimeAsync(EVERY_MS)

        // Then:
        expect(body).not.toHaveBeenCalled()
        expect(log).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ name: TypeFailure.name }))
      })

    })

    describe('when the lock store fails', () => {

      it('should skip the run, report StoreFailure and try again the next period', async () => {
        // Given:
        vi.spyOn(lock, 'acquire').mockRejectedValueOnce(new Error(faker.lorem.word()))
        processOf('a')

        // When:
        await vi.advanceTimersByTimeAsync(2 * EVERY_MS)

        // Then:
        expect(body).toHaveBeenCalledOnce()
        expect(log).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ name: StoreFailure.name }))
      })

    })

    describe('when renewing fails', () => {

      it('should stop renewing and finish the run', async () => {
        // Given:
        const extend = vi.spyOn(lock, 'extend').mockRejectedValue(new Error(faker.lorem.word()))

        processOf('a', async () => {
          await sleep(LONG_RUN_MS)
          body('a')
        })

        // When:
        await vi.advanceTimersByTimeAsync(EVERY_MS + LONG_RUN_MS)

        // Then:
        expect(extend).toHaveBeenCalledOnce()
        expect(body).toHaveBeenCalledExactlyOnceWith('a')
      })

    })

    describe('when the shared key is invalid', () => {

      it.each<[string, unknown]>([
        ['an empty key', ''],
        ['a key with a hash tag', '{sweep}'],
        ['a key that is not a string', 42],
      ])('should throw TypeFailure for %s', (_case, key) => {
        expect(() => Reflect.apply(Method.Interval, undefined, [{
          every_ms: EVERY_MS,
          shared: key,
        }])).toThrow(TypeFailure)
      })

    })

  })

})

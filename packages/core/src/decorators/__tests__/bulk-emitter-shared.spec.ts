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
import { StoreFailure, TypeFailure } from '../../exceptions'
import { TsFoundation } from '../../lifecycle'
import { MemoryQueueStore } from '../../stores'
import { SharedBulkEmitterArgs } from '../lib/method.types'

type Event = {
  app: string
  id: string
}

const SHARED = 'target.events'
const AMOUNT = 3
const PER_MS = 1_000
const TTL_MS = 3_000

describe('Method.BulkEmitter({ shared })', () => {

  let sent: Mock
  let queue: MemoryQueueStore
  let error: Error
  let gate: Promise<void>
  let open: () => void

  const eventOf = (app: string = faker.word.noun()): Event => ({
    app,
    id: faker.string.uuid(),
  })

  /**
   * One process: each call declares the decorated methods anew, so their senders are their own while the
   * entries live in the store.
   */
  const podOf = () => {

    class Target {

      @Method.BulkEmitter<Event>({
        amount: AMOUNT,
        per_ms: PER_MS,
        shared: SHARED,
        ttl_ms: TTL_MS,
      })
      async send (events: Event[]): Promise<void> {
        await sent(this, events)
      }

      @Method.BulkEmitter<Event>({
        amount: AMOUNT,
        group_by: event => event.app,
        per_ms: PER_MS,
        shared: 'target.grouped',
        ttl_ms: TTL_MS,
      })
      async grouped (events: Event[]): Promise<void> {
        await sent(this, events)
      }

      @Method.BulkEmitter<Event>({ shared: 'target.defaults' })
      async defaults (events: Event[]): Promise<void> {
        await sent(this, events)
      }

      @Method.BulkEmitter<bigint>({ shared: 'target.numbers' })
      async numbers (values: bigint[]): Promise<void> {
        await sent(this, values)
      }

    }

    return Target
  }

  const flush = (): Promise<unknown> => vi.advanceTimersByTimeAsync(0)

  beforeEach(() => {
    vi.useFakeTimers()
    sent = vi.fn()
    queue = new MemoryQueueStore()
    error = new Error(faker.lorem.word())
    gate = new Promise(resolve => { open = resolve })

    TsFoundation.setup({ stores: { queue } })
  })

  afterEach(async () => {
    open()
    await TsFoundation.dispose()
    TsFoundation.setup({ stores: { queue: undefined } })
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.resetAllMocks()
  })

  describe('happy path', () => {

    describe('when a call pushes entries', () => {

      it('should resolve before the entries are sent', async () => {
        // When:
        await new (podOf())().send([eventOf()])

        // Then:
        expect(sent).not.toHaveBeenCalled()
      })

      it('should send them with the instance of the call per_ms after the first push', async () => {
        // Given:
        const target = new (podOf())()
        const events = [eventOf(), eventOf()]

        await target.send(events)

        // When:
        await vi.advanceTimersByTimeAsync(PER_MS - 1)

        // Then: not yet
        expect(sent).not.toHaveBeenCalled()

        await vi.advanceTimersByTimeAsync(1)
        expect(sent).toHaveBeenCalledExactlyOnceWith(target, events)
      })

      it('should send them per_ms after the first push, not the last', async () => {
        // Given:
        const target = new (podOf())()
        const [first, second] = [eventOf(), eventOf()]

        await target.send([first])
        await vi.advanceTimersByTimeAsync(PER_MS / 2)
        await target.send([second])

        // When:
        await vi.advanceTimersByTimeAsync(PER_MS / 2)

        // Then:
        expect(sent).toHaveBeenCalledExactlyOnceWith(target, [first, second])
      })

    })

    describe('when the pushes of the process reach amount', () => {

      it('should send at once', async () => {
        // Given:
        const events = [eventOf(), eventOf(), eventOf()]

        // When:
        await new (podOf())().send(events)
        await flush()

        // Then:
        expect(sent).toHaveBeenCalledExactlyOnceWith(expect.anything(), events)
      })

      it('should keep claiming while a claim comes back full', async () => {
        // Given:
        const events = [eventOf(), eventOf(), eventOf(), eventOf(), eventOf()]

        // When:
        await new (podOf())().send(events)
        await flush()

        // Then:
        expect(sent).toHaveBeenNthCalledWith(1, expect.anything(), events.slice(0, 3))
        expect(sent).toHaveBeenNthCalledWith(2, expect.anything(), events.slice(3))
      })

    })

    describe('when several instances call', () => {

      it('should send with the instance of the latest call', async () => {
        // Given:
        const Pod = podOf()
        const latest = new Pod()

        await new Pod().send([eventOf()])
        await latest.send([eventOf()])

        // When:
        await vi.advanceTimersByTimeAsync(PER_MS)

        // Then: the same object, not an equal one
        expect(sent).toHaveBeenCalledOnce()
        expect(sent.mock.calls[0]?.[0]).toBe(latest)
      })

    })

    describe('when another process pushed entries', () => {

      it('should send them in one batch with its own', async () => {
        // Given:
        const theirs = eventOf()
        const ours = eventOf()

        await new (podOf())().send([theirs])
        await new (podOf())().send([ours])

        // When:
        await vi.advanceTimersByTimeAsync(PER_MS)

        // Then:
        expect(sent).toHaveBeenCalledExactlyOnceWith(expect.anything(), [theirs, ours])
      })

    })

    describe('when a process stopped before sending', () => {

      it('should leave its entries for the next send of another process', async () => {
        // Given: a process pushed, then was disposed
        const leftover = eventOf()
        const fresh = eventOf()

        await new (podOf())().send([leftover])
        await TsFoundation.dispose()

        // When:
        await new (podOf())().send([fresh])
        await vi.advanceTimersByTimeAsync(PER_MS)

        // Then:
        expect(sent).toHaveBeenCalledExactlyOnceWith(expect.anything(), [leftover, fresh])
      })

    })

    describe('when group_by is given', () => {

      it('should send one batch per group', async () => {
        // Given:
        const [a1, b1, a2] = [eventOf('a'), eventOf('b'), eventOf('a')]

        // When:
        await new (podOf())().grouped([a1, b1, a2])
        await flush()

        // Then:
        expect(sent).toHaveBeenCalledTimes(2)
        expect(sent).toHaveBeenCalledWith(expect.anything(), [a1, a2])
        expect(sent).toHaveBeenCalledWith(expect.anything(), [b1])
      })

    })

    describe('when a batch is sent', () => {

      it('should remove its entries from the queue', async () => {
        // Given:
        await new (podOf())().send([eventOf()])
        await vi.advanceTimersByTimeAsync(PER_MS)

        // When:
        vi.advanceTimersByTime(TTL_MS)

        // Then:
        await expect(queue.claim({
          key: { name: SHARED },
          limit: AMOUNT,
          ttl_ms: TTL_MS,
        })).resolves.toEqual([])
      })

    })

  })

  describe('edge cases', () => {

    describe('when the method runs longer than ttl_ms', () => {

      it('should extend the claim every ttl_ms / 3', async () => {
        // Given:
        const extend = vi.spyOn(queue, 'extend')

        sent.mockReturnValueOnce(gate)
        await new (podOf())().send([eventOf(), eventOf(), eventOf()])
        await flush()

        // When:
        await vi.advanceTimersByTimeAsync(TTL_MS)

        // Then:
        expect(extend).toHaveBeenCalledTimes(3)
      })

      it('should keep its entries from another process', async () => {
        // Given: a send outliving ttl_ms
        const fresh = eventOf()

        sent.mockReturnValueOnce(gate)
        await new (podOf())().send([eventOf(), eventOf(), eventOf()])
        await flush()
        await vi.advanceTimersByTimeAsync(TTL_MS * 2)

        // When:
        await new (podOf())().send([fresh])
        await vi.advanceTimersByTimeAsync(PER_MS)

        // Then:
        expect(sent).toHaveBeenCalledTimes(2)
        expect(sent).toHaveBeenLastCalledWith(expect.anything(), [fresh])
      })

      it('should stop extending once the method settles', async () => {
        // Given:
        const extend = vi.spyOn(queue, 'extend')

        await new (podOf())().send([eventOf(), eventOf(), eventOf()])
        await flush()

        // When:
        await vi.advanceTimersByTimeAsync(TTL_MS)

        // Then:
        expect(extend).not.toHaveBeenCalled()
      })

    })

    describe('when the method rejects', () => {

      it('should remove the batch without sending it again', async () => {
        // Given:
        sent.mockRejectedValueOnce(error)
        await new (podOf())().send([eventOf(), eventOf(), eventOf()])
        await flush()

        // When:
        await vi.advanceTimersByTimeAsync(TTL_MS)
        await new (podOf())().send([eventOf()])
        await vi.advanceTimersByTimeAsync(PER_MS)

        // Then:
        expect(sent).toHaveBeenCalledTimes(2)
      })

    })

    describe('when a call has no entries', () => {

      it('should resolve without pushing', async () => {
        // Given:
        const push = vi.spyOn(queue, 'push')

        // When:
        await new (podOf())().send([])

        // Then:
        expect(push).not.toHaveBeenCalled()
      })

    })

    describe('when amount, per_ms and ttl_ms are not given', () => {

      it('should claim 100 entries for 30 seconds, 1 second after the first push', async () => {
        // Given:
        const claim = vi.spyOn(queue, 'claim')

        await new (podOf())().defaults([eventOf()])

        // When:
        await vi.advanceTimersByTimeAsync(1_000)

        // Then:
        expect(claim).toHaveBeenCalledWith({
          key: { name: 'target.defaults' },
          limit: 100,
          ttl_ms: 30_000,
        })
      })

    })

    describe('when disposed', () => {

      it('should NOT send the pushed entries', async () => {
        // Given:
        await new (podOf())().send([eventOf()])

        // When:
        await TsFoundation.dispose()
        await vi.advanceTimersByTimeAsync(PER_MS)

        // Then:
        expect(sent).not.toHaveBeenCalled()
      })

      it('should wait for a send in flight', async () => {
        // Given:
        const settled = vi.fn()

        sent.mockReturnValueOnce(gate)
        await new (podOf())().send([eventOf(), eventOf(), eventOf()])
        await flush()

        // When:
        const sut = TsFoundation.dispose().then(settled)

        await flush()

        // Then:
        expect(settled).not.toHaveBeenCalled()

        open()
        await sut
        expect(settled).toHaveBeenCalledOnce()
      })

    })

  })

  describe('error paths', () => {

    describe('when the push fails', () => {

      it('should reject with StoreFailure caused by the store error', async () => {
        // Given:
        vi.spyOn(queue, 'push').mockRejectedValue(error)

        // When:
        const sut = new (podOf())().send([eventOf()])

        // Then:
        await expect(sut).rejects.toBeInstanceOf(StoreFailure)
        await expect(sut).rejects.toMatchObject({ cause: error })
      })

    })

    describe('when the entries cannot be encoded', () => {

      it('should reject with TypeFailure without pushing', async () => {
        // Given:
        const push = vi.spyOn(queue, 'push')

        // When:
        const sut = new (podOf())().numbers([1n])

        // Then:
        await expect(sut).rejects.toBeInstanceOf(TypeFailure)
        expect(push).not.toHaveBeenCalled()
      })

    })

    describe('when no store is registered', () => {

      it('should reject with TypeFailure', async () => {
        // Given:
        TsFoundation.setup({ stores: { queue: undefined } })

        // When:
        const sut = new (podOf())().send([eventOf()])

        // Then:
        await expect(sut).rejects.toBeInstanceOf(TypeFailure)
      })

    })

    describe('when the claim fails', () => {

      it('should leave the entries for a later send', async () => {
        // Given:
        const event = eventOf()

        vi.spyOn(queue, 'claim').mockRejectedValueOnce(error)
        await new (podOf())().send([event])
        await vi.advanceTimersByTimeAsync(PER_MS)

        // When:
        const fresh = eventOf()

        await new (podOf())().send([fresh])
        await vi.advanceTimersByTimeAsync(PER_MS)

        // Then:
        expect(sent).toHaveBeenCalledExactlyOnceWith(expect.anything(), [event, fresh])
      })

    })

    describe('when the acknowledgement fails', () => {

      it('should let the batch be sent again once its claim expired', async () => {
        // Given:
        const events = [eventOf(), eventOf(), eventOf()]

        vi.spyOn(queue, 'ack').mockRejectedValueOnce(error)
        await new (podOf())().send(events)
        await flush()

        // When:
        await vi.advanceTimersByTimeAsync(TTL_MS)
        await new (podOf())().send([eventOf()])
        await flush()
        await vi.advanceTimersByTimeAsync(PER_MS)

        // Then:
        expect(sent).toHaveBeenNthCalledWith(2, expect.anything(), events)
      })

    })

    describe('when the args are invalid', () => {

      /**
       * Args the overloads reject at compile time, called past the types to check the runtime guard.
       */
      it.each<[string, Partial<SharedBulkEmitterArgs<Event>>]>([
        ['an empty shared key', { shared: '' }],
        ['a zero ttl_ms', {
          shared: SHARED,
          ttl_ms: 0,
        }],
      ])('should throw TypeFailure for %s', (_name, args) => {
        expect(() => Reflect.apply(Method.BulkEmitter, undefined, [args])).toThrow(TypeFailure)
      })

    })

  })

})

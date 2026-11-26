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
import { TypeFailure } from '../../exceptions'
import { TsFoundation } from '../../lifecycle'

import { contextOf } from './context'

type Event = {
  app: string
  id: number
}

type Run = (this: object, entries: number[]) => Promise<void>

const AMOUNT = 3
const PER_MS = 1_000

const eventOf = (app: string, id: number): Event => ({
  app,
  id,
})

describe('Method.Bulk', () => {

  let sent: Mock
  let error: Error

  class Target {

    @Method.Bulk({
      amount: AMOUNT,
      per_ms: PER_MS,
    })
    async send (entries: number[]): Promise<void> {
      await sent(this, entries)
    }

    @Method.Bulk<Event>({
      amount: AMOUNT,
      by: event => event.app,
      per_ms: PER_MS,
    })
    async track (events: Event[]): Promise<void> {
      await sent(this, events)
    }

    @Method.Bulk()
    async defaults (entries: number[]): Promise<void> {
      await sent(this, entries)
    }

  }

  const flush = (): Promise<unknown> => vi.advanceTimersByTimeAsync(0)

  beforeEach(() => {
    vi.useFakeTimers()
    sent = vi.fn()
    error = new Error(faker.lorem.word())
  })

  afterEach(async () => {
    await TsFoundation.dispose()
    vi.useRealTimers()
    vi.resetAllMocks()
  })

  describe('when the batch reaches amount', () => {

    it('should send the batch at once and resolve every call in it', async () => {
      // Given: two entries buffered
      const target = new Target()
      const first = target.send([1, 2])

      // When:
      const sut = target.send([3])

      await flush()

      // Then:
      expect(sent).toHaveBeenCalledExactlyOnceWith(target, [1, 2, 3])
      await expect(first).resolves.toBeUndefined()
      await expect(sut).resolves.toBeUndefined()
    })

    it('should split a large call into batches of amount', async () => {
      // Given:
      const target = new Target()

      // When:
      const sut = target.send([1, 2, 3, 4, 5, 6, 7])

      await flush()

      // Then: two full batches at once, the rest after per_ms
      expect(sent.mock.calls).toEqual([[target, [1, 2, 3]], [target, [4, 5, 6]]])

      await vi.advanceTimersByTimeAsync(PER_MS)

      expect(sent).toHaveBeenLastCalledWith(target, [7])
      await expect(sut).resolves.toBeUndefined()
    })

  })

  describe('when the batch stays under amount', () => {

    it('should send it per_ms after its first entry', async () => {
      // Given:
      const target = new Target()
      const sut = target.send([1])

      // When:
      await vi.advanceTimersByTimeAsync(PER_MS - 1)

      // Then: not before per_ms
      expect(sent).not.toHaveBeenCalled()

      await vi.advanceTimersByTimeAsync(1)
      expect(sent).toHaveBeenCalledExactlyOnceWith(target, [1])
      await expect(sut).resolves.toBeUndefined()
    })

    it('should NOT restart the timer when more entries come', async () => {
      // Given: an entry at 0 and another at per_ms / 2
      const target = new Target()

      void target.send([1])
      await vi.advanceTimersByTimeAsync(PER_MS / 2)
      void target.send([2])

      // When:
      await vi.advanceTimersByTimeAsync(PER_MS / 2)

      // Then:
      expect(sent).toHaveBeenCalledExactlyOnceWith(target, [1, 2])
    })

  })

  describe('when by is set', () => {

    it('should batch each group on its own', async () => {
      // Given:
      const target = new Target()
      const a1 = eventOf('a', 1)
      const b1 = eventOf('b', 1)
      const a2 = eventOf('a', 2)

      // When:
      void target.track([a1, b1, a2])
      await vi.advanceTimersByTimeAsync(PER_MS)

      // Then:
      expect(sent.mock.calls).toEqual([[target, [a1, a2]], [target, [b1]]])
    })

    it('should count amount per group', async () => {
      // Given:
      const target = new Target()
      const events = [eventOf('a', 1), eventOf('b', 1), eventOf('a', 2), eventOf('a', 3)]

      // When:
      void target.track(events)
      await flush()

      // Then: group a is full, group b waits
      expect(sent).toHaveBeenCalledExactlyOnceWith(target, [events[0], events[2], events[3]])
    })

    it('should reject with TypeFailure when by returns no string', async () => {
      // Given:
      class Numbered {

        @Method.Bulk<Event>({ by: event => event.id as unknown as string })
        async track (events: Event[]): Promise<void> {
          await sent(this, events)
        }

      }

      // When:
      const sut = new Numbered().track([eventOf('a', 1)])

      // Then:
      await expect(sut).rejects.toBeInstanceOf(TypeFailure)
      expect(sent).not.toHaveBeenCalled()
    })

  })

  describe('when a batch fails', () => {

    it('should reject the calls in that batch only', async () => {
      // Given: the first batch sent (group a) fails
      const target = new Target()

      sent.mockRejectedValueOnce(error)

      // When:
      const a = target.track([eventOf('a', 1)])
      const b = target.track([eventOf('b', 1)])
      const settled = expect(a).rejects.toBe(error)

      await vi.advanceTimersByTimeAsync(PER_MS)

      // Then:
      await settled
      await expect(b).resolves.toBeUndefined()
    })

  })

  describe('when called with no entries', () => {

    it('should resolve without sending', async () => {
      // Given:
      const target = new Target()

      // When:
      const sut = target.send([])

      await vi.advanceTimersByTimeAsync(PER_MS)

      // Then:
      await expect(sut).resolves.toBeUndefined()
      expect(sent).not.toHaveBeenCalled()
    })

  })

  describe('when called on different instances', () => {

    it('should batch per instance', async () => {
      // Given:
      const a = new Target()
      const b = new Target()

      // When:
      void a.send([1])
      void b.send([2])
      await vi.advanceTimersByTimeAsync(PER_MS)

      // Then:
      expect(sent.mock.calls).toEqual([[a, [1]], [b, [2]]])
    })

  })

  describe('when amount and per_ms are not given', () => {

    it('should send 100 entries at once', async () => {
      // Given:
      const target = new Target()
      const entries = faker.helpers.multiple(() => faker.number.int(), { count: 100 })

      // When:
      void target.defaults(entries)
      await flush()

      // Then:
      expect(sent).toHaveBeenCalledExactlyOnceWith(target, entries)
    })

    it('should send a smaller batch after 1 second', async () => {
      // Given:
      const target = new Target()

      void target.defaults([1])

      // When:
      await vi.advanceTimersByTimeAsync(999)

      // Then:
      expect(sent).not.toHaveBeenCalled()

      await vi.advanceTimersByTimeAsync(1)
      expect(sent).toHaveBeenCalledOnce()
    })

  })

  describe('when TsFoundation.dispose is called', () => {

    it('should send the open batches at once and resolve after they are sent', async () => {
      // Given: a batch under amount
      const target = new Target()
      const sut = target.send([1, 2])

      // When:
      await TsFoundation.dispose()

      // Then:
      expect(sent).toHaveBeenCalledExactlyOnceWith(target, [1, 2])
      await expect(sut).resolves.toBeUndefined()
    })

    it('should send only that instance\'s batches when given one', async () => {
      // Given:
      const a = new Target()
      const b = new Target()

      void a.send([1])
      void b.send([2])

      // When:
      await TsFoundation.dispose(a)

      // Then:
      expect(sent).toHaveBeenCalledExactlyOnceWith(a, [1])
    })

    it('should NOT send a batch again once it was sent', async () => {
      // Given: a batch sent by amount
      const target = new Target()

      await target.send([1, 2, 3])

      // When:
      await TsFoundation.dispose()

      // Then:
      expect(sent).toHaveBeenCalledOnce()
    })

  })

  it('should keep the method name', () => {
    expect(new Target().send.name).toBe('send')
  })

  describe('when used as a standard decorator', () => {

    let sut: Run

    let owner: object

    beforeEach(() => {
      owner = {}

      const run: Run = async function (this: object, entries: number[]) {
        await sent(this, entries)
      }

      sut = Method.Bulk({ amount: 2 })(run, contextOf('run', run))
    })

    it('should send a batch once it reaches amount', async () => {
      // When:
      const first = sut.call(owner, [1])
      const second = sut.call(owner, [2])

      await flush()

      // Then:
      expect(sent).toHaveBeenCalledExactlyOnceWith(owner, [1, 2])
      await expect(first).resolves.toBeUndefined()
      await expect(second).resolves.toBeUndefined()
    })

    it('should keep the method name', () => {
      expect(sut.name).toBe('run')
    })

  })

})

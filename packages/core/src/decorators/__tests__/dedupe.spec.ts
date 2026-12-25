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

import {
  Dedupe,
  DedupeEntriesArgs,
  DedupeKeyArgs,
  Fn,
  Method,
} from '..'
import {
  OperationAbortedIssue,
  StoreFailure,
  TypeFailure,
} from '../../exceptions'
import { TsFoundation } from '../../lifecycle'
import { MemoryLockStore } from '../../stores'

import { RecordingTelemetry, recordingTelemetry } from './telemetry'

const TTL_MS = 60_000

type Event = {
  id: string
  value: number
}

const eventOf = (id: string): Event => ({
  id,
  value: faker.number.int(),
})

describe('Method.Dedupe', () => {

  let body: Mock
  let log: Mock
  let recording: RecordingTelemetry

  beforeEach(() => {
    vi.useFakeTimers()
    body = vi.fn()
    log = vi.fn()
    recording = recordingTelemetry()
    TsFoundation
      .setLogger({ logger: { log } })
      .setTelemetry({ telemetry: recording.telemetry })
  })

  afterEach(async () => {
    await TsFoundation.dispose()
    TsFoundation.reset()
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.resetAllMocks()
  })

  describe('with key', () => {

    const handlerOf = (args: { error?: boolean; max_keys?: number; shared?: string } = {}) => Fn.Dedupe({
      key: (id: string) => id,
      ttl_ms: TTL_MS,
      ...args,
    } as DedupeKeyArgs<[string]>)(async function handle (id: string): Promise<string | undefined> {
      body(id)

      return `handled ${ id }`
    })

    describe('happy path', () => {

      it('should run the first call with a key and resolve with its result', async () => {
        // Given:
        const handle = handlerOf()

        // When:
        const result = await handle('a')

        // Then:
        expect(result).toBe('handled a')
        expect(body).toHaveBeenCalledExactlyOnceWith('a')
      })

      it('should skip a repeat within ttl_ms, resolving to undefined', async () => {
        // Given:
        const handle = handlerOf()

        await handle('a')

        // When:
        const result = await handle('a')

        // Then:
        expect(result).toBeUndefined()
        expect(body).toHaveBeenCalledOnce()
      })

      it('should run calls with other keys', async () => {
        // Given:
        const handle = handlerOf()

        // When:
        await handle('a')
        await handle('b')

        // Then:
        expect(body.mock.calls).toEqual([['a'], ['b']])
      })

      it('should run a repeat once ttl_ms has passed', async () => {
        // Given:
        const handle = handlerOf()

        await handle('a')
        vi.advanceTimersByTime(TTL_MS)

        // When:
        await handle('a')

        // Then:
        expect(body).toHaveBeenCalledTimes(2)
      })

      it('should record a deduped event of size 1', async () => {
        // Given:
        const handle = handlerOf()

        await handle('a')

        // When:
        await handle('a')

        // Then:
        expect(recording.events).toEqual([{
          decorator: 'Method.Dedupe',
          function: 'handle',
          name: 'deduped',
          scope: 'global',
          size: 1,
        }])
      })

    })

    describe('edge cases', () => {

      it('should skip a repeat made while the first call runs', async () => {
        // Given:
        let finish = (): void => undefined
        const handle = Fn.Dedupe({
          key: (id: string) => id,
          ttl_ms: TTL_MS,
        })(async (id: string): Promise<void> => {
          body(id)
          await new Promise<void>(resolve => {
            finish = resolve
          })
        })
        const first = handle('a')

        // When:
        const repeat = await handle('a')

        finish()
        await first

        // Then:
        expect(repeat).toBeUndefined()
        expect(body).toHaveBeenCalledOnce()
      })

      it('should keep keys per instance without shared', async () => {
        // Given:
        class Handler {

          @Method.Dedupe({
            key: (id: string) => id,
            ttl_ms: TTL_MS,
          })
          async handle (id: string): Promise<void> {
            body(id)
          }

        }

        // When:
        await new Handler().handle('a')
        await new Handler().handle('a')

        // Then:
        expect(body).toHaveBeenCalledTimes(2)
      })

      it('should evict the oldest key past max_keys', async () => {
        // Given:
        const handle = handlerOf({ max_keys: 2 })

        await handle('a')
        await handle('b')
        await handle('c')

        // When:
        await handle('a')
        await handle('c')

        // Then: a was evicted, c was not
        expect(body.mock.calls).toEqual([['a'], ['b'], ['c'], ['a']])
      })

    })

    describe('error paths', () => {

      it('should free the key of a failed call, so a retry runs', async () => {
        // Given:
        const handle = Fn.Dedupe({
          key: (id: string) => id,
          ttl_ms: TTL_MS,
        })(async (id: string): Promise<void> => {
          body(id)

          if (body.mock.calls.length === 1) throw new Error('down')
        })

        await expect(handle('a')).rejects.toThrow('down')

        // When:
        await handle('a')

        // Then:
        expect(body).toHaveBeenCalledTimes(2)
      })

      it('should reject a repeat with OperationAbortedIssue when error is true', async () => {
        // Given:
        const handle = handlerOf({ error: true })

        await handle('a')

        // When:
        const repeat = handle('a')

        // Then:
        await expect(repeat).rejects.toBeInstanceOf(OperationAbortedIssue)
      })

      it.each<[string, unknown]>([
        ['an empty key', ''],
        ['a key that is not a string', 42],
      ])('should reject with TypeFailure for %s without running', async (_case, value) => {
        // Given:
        const handle = Fn.Dedupe({
          key: () => value as string,
          ttl_ms: TTL_MS,
        })(async (): Promise<void> => body())

        // When:
        const call = handle()

        // Then:
        await expect(call).rejects.toBeInstanceOf(TypeFailure)
        expect(body).not.toHaveBeenCalled()
      })

      it('should reject with the error of a key that throws', async () => {
        // Given:
        const handle = Fn.Dedupe({
          key: (): string => {
            throw new RangeError('no id')
          },
          ttl_ms: TTL_MS,
        })(async (): Promise<void> => body())

        // When:
        const call = handle()

        // Then:
        await expect(call).rejects.toThrow('no id')
        expect(body).not.toHaveBeenCalled()
      })

    })

  })

  describe('with entries', () => {

    let sent: Mock

    const senderOf = (args: { error?: boolean; shared?: string } = {}) => Fn.Dedupe({
      entries: (event: Event) => event.id,
      ttl_ms: TTL_MS,
      ...args,
    } as DedupeEntriesArgs<Event>)(async function send (events: Event[], tag?: string): Promise<number | undefined> {
      sent(events.map(({ id }) => id), tag)

      return events.length
    })

    beforeEach(() => {
      sent = vi.fn()
    })

    describe('happy path', () => {

      it('should pass the entries not yet seen, in order, and the other arguments', async () => {
        // Given:
        const send = senderOf()

        await send([eventOf('b')])

        // When:
        const result = await send([eventOf('a'), eventOf('b'), eventOf('c')], 'second')

        // Then:
        expect(result).toBe(2)
        expect(sent.mock.calls[1]).toEqual([['a', 'c'], 'second'])
      })

      it('should keep the first entry of a key repeated in one batch', async () => {
        // Given:
        const send = senderOf()
        const first = eventOf('a')

        // When:
        await send([first, eventOf('a')])

        // Then:
        expect(sent).toHaveBeenCalledExactlyOnceWith(['a'], undefined)
      })

      it('should leave the caller\'s array as it is', async () => {
        // Given:
        const send = senderOf()
        const events = [eventOf('a'), eventOf('a')]

        // When:
        await send(events)

        // Then:
        expect(events).toHaveLength(2)
      })

      it('should record the entries it dropped', async () => {
        // Given:
        const send = senderOf()

        await send([eventOf('a')])

        // When:
        await send([eventOf('a'), eventOf('b'), eventOf('b')])

        // Then:
        expect(recording.events).toEqual([expect.objectContaining({
          name: 'deduped',
          size: 2,
        })])
      })

    })

    describe('edge cases', () => {

      it('should not call the method when every entry was seen', async () => {
        // Given:
        const send = senderOf()

        await send([eventOf('a')])

        // When:
        const result = await send([eventOf('a')])

        // Then:
        expect(result).toBeUndefined()
        expect(sent).toHaveBeenCalledOnce()
      })

      it('should reject with OperationAbortedIssue when every entry was seen and error is true', async () => {
        // Given:
        const send = senderOf({ error: true })

        await send([eventOf('a')])

        // When:
        const call = send([eventOf('a')])

        // Then:
        await expect(call).rejects.toBeInstanceOf(OperationAbortedIssue)
      })

      it('should NOT reject a batch with some entries left when error is true', async () => {
        // Given:
        const send = senderOf({ error: true })

        await send([eventOf('a')])

        // When:
        const result = await send([eventOf('a'), eventOf('b')])

        // Then:
        expect(result).toBe(1)
      })

    })

    describe('error paths', () => {

      it('should free the batch\'s keys when the method fails', async () => {
        // Given:
        const send = Fn.Dedupe({
          entries: (event: Event) => event.id,
          ttl_ms: TTL_MS,
        })(async (events: Event[]): Promise<void> => {
          sent(events.map(({ id }) => id))

          if (sent.mock.calls.length === 1) throw new Error('down')
        })

        await expect(send([eventOf('a'), eventOf('b')])).rejects.toThrow('down')

        // When:
        await send([eventOf('a'), eventOf('b')])

        // Then:
        expect(sent.mock.calls[1]).toEqual([['a', 'b']])
      })

      it('should reject with TypeFailure when the first argument is not an array', async () => {
        // Given:
        const send = senderOf()

        // When:
        const call = Reflect.apply(send, undefined, [eventOf('a')]) as Promise<unknown>

        // Then:
        await expect(call).rejects.toBeInstanceOf(TypeFailure)
        expect(sent).not.toHaveBeenCalled()
      })

    })

  })

  describe('with shared', () => {

    let lock: MemoryLockStore
    let shared: string

    /**
     * One process: a wrapper of its own, sharing only the lock store.
     */
    const processOf = (name: string): (id: string) => Promise<void> => Fn.Dedupe({
      key: (id: string) => id,
      shared,
      ttl_ms: TTL_MS,
    })(async (id: string): Promise<void> => {
      body(name, id)
    })

    beforeEach(() => {
      lock = new MemoryLockStore()
      shared = `orders.${ faker.string.alpha(8) }`
      TsFoundation.setStore({ lock })
    })

    it('should run each key once across processes', async () => {
      // Given:
      const a = processOf('a')
      const b = processOf('b')

      // When:
      await Promise.all([a('o-1'), b('o-1'), b('o-2')])

      // Then:
      expect(body).toHaveBeenCalledTimes(2)
    })

    it('should take the key with the dedupe prefix for ttl_ms', async () => {
      // Given:
      const acquire = vi.spyOn(lock, 'acquire')

      // When:
      await processOf('a')('o-1')

      // Then:
      expect(acquire).toHaveBeenCalledExactlyOnceWith({
        key: {
          id: 'dedupe:o-1',
          name: shared,
        },
        ttl_ms: TTL_MS,
      })
    })

    it('should take a batch\'s keys at once', async () => {
      // Given:
      const acquire = vi.spyOn(lock, 'acquire')
      const send = Fn.Dedupe({
        entries: (event: Event) => event.id,
        shared,
        ttl_ms: TTL_MS,
      })(async (events: Event[]): Promise<void> => body(events.length))

      // When:
      await send([eventOf('a'), eventOf('b'), eventOf('c')])

      // Then:
      expect(acquire).toHaveBeenCalledTimes(3)
      expect(body).toHaveBeenCalledExactlyOnceWith(3)
    })

    it('should release the key of a failed call', async () => {
      // Given:
      const release = vi.spyOn(lock, 'release')
      const handle = Fn.Dedupe({
        key: (id: string) => id,
        shared,
        ttl_ms: TTL_MS,
      })(async (id: string): Promise<void> => {
        throw new Error(`down ${ id }`)
      })

      // When:
      await expect(handle('o-1')).rejects.toThrow('down')

      // Then:
      expect(release).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
        key: {
          id: 'dedupe:o-1',
          name: shared,
        },
      }))
      await expect(processOf('b')('o-1')).resolves.toBeUndefined()
      expect(body).toHaveBeenCalledExactlyOnceWith('b', 'o-1')
    })

    it('should reject with TypeFailure without a lock store', async () => {
      // Given:
      TsFoundation.setStore({ lock: undefined })

      // When:
      const call = processOf('a')('o-1')

      // Then:
      await expect(call).rejects.toBeInstanceOf(TypeFailure)
      expect(body).not.toHaveBeenCalled()
    })

    it('should reject with StoreFailure, releasing the keys it took, when an acquire fails', async () => {
      // Given:
      const release = vi.spyOn(lock, 'release')
      const acquire = lock.acquire.bind(lock)

      vi.spyOn(lock, 'acquire').mockImplementation(async args => {
        if (args.key.id === 'dedupe:b') throw new Error('down')

        return acquire(args)
      })

      const send = Fn.Dedupe({
        entries: (event: Event) => event.id,
        shared,
        ttl_ms: TTL_MS,
      })(async (events: Event[]): Promise<void> => body(events))

      // When:
      const call = send([eventOf('a'), eventOf('b')])

      // Then:
      await expect(call).rejects.toBeInstanceOf(StoreFailure)
      expect(body).not.toHaveBeenCalled()
      expect(release).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
        key: {
          id: 'dedupe:a',
          name: shared,
        },
      }))
    })

    it('should report a failed release and reject with the method\'s error', async () => {
      // Given:
      vi.spyOn(lock, 'release').mockRejectedValue(new Error('store down'))

      const handle = Fn.Dedupe({
        key: (id: string) => id,
        shared,
        ttl_ms: TTL_MS,
      })(async (id: string): Promise<void> => {
        throw new RangeError(`down ${ id }`)
      })

      // When:
      const call = handle('o-1')

      // Then:
      await expect(call).rejects.toBeInstanceOf(RangeError)
      expect(log).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ name: StoreFailure.name }))
    })

  })

  describe('Dedupe.forget', () => {

    let lock: MemoryLockStore
    let shared: string

    const handlerOf = (): (id: string) => Promise<void> => Fn.Dedupe({
      key: (id: string) => id,
      shared,
      ttl_ms: TTL_MS,
    })(async (id: string): Promise<void> => {
      body(id)
    })

    beforeEach(() => {
      lock = new MemoryLockStore()
      shared = `orders.${ faker.string.alpha(8) }`
      TsFoundation.setStore({ lock })
    })

    describe('happy path', () => {

      it('should let the next call with the key run, in any process', async () => {
        // Given:
        await handlerOf()('o-1')

        // When:
        await Dedupe.forget({
          key: 'o-1',
          shared,
        })
        await handlerOf()('o-1')

        // Then:
        expect(body).toHaveBeenCalledTimes(2)
      })

      it('should delete the prefixed key', async () => {
        // Given:
        const remove = vi.spyOn(lock, 'delete')

        // When:
        await Dedupe.forget({
          key: 'o-1',
          shared,
        })

        // Then:
        expect(remove).toHaveBeenCalledExactlyOnceWith({
          key: {
            id: 'dedupe:o-1',
            name: shared,
          },
        })
      })

      it('should leave other keys taken', async () => {
        // Given:
        const handle = handlerOf()

        await handle('o-1')
        await handle('o-2')

        // When:
        await Dedupe.forget({
          key: 'o-1',
          shared,
        })
        await handle('o-2')

        // Then:
        expect(body).toHaveBeenCalledTimes(2)
      })

    })

    describe('edge cases', () => {

      it('should resolve for a key never taken', async () => {
        await expect(Dedupe.forget({
          key: 'o-1',
          shared,
        })).resolves.toBeUndefined()
      })

    })

    describe('error paths', () => {

      it('should reject with TypeFailure for a lock store without delete', async () => {
        // Given:
        TsFoundation.setStore({
          lock: {
            acquire: lock.acquire.bind(lock),
            extend: lock.extend.bind(lock),
            release: lock.release.bind(lock),
          },
        })

        // When:
        const forgotten = Dedupe.forget({
          key: 'o-1',
          shared,
        })

        // Then:
        await expect(forgotten).rejects.toBeInstanceOf(TypeFailure)
      })

      it('should reject with StoreFailure when the store fails', async () => {
        // Given:
        vi.spyOn(lock, 'delete').mockRejectedValue(new Error('down'))

        // When:
        const forgotten = Dedupe.forget({
          key: 'o-1',
          shared,
        })

        // Then:
        await expect(forgotten).rejects.toBeInstanceOf(StoreFailure)
      })

      it.each<[string, unknown]>([
        ['no args', undefined],
        ['an empty key', {
          key: '',
          shared: 'orders',
        }],
        ['an empty shared', {
          key: 'o-1',
          shared: '',
        }],
      ])('should reject with TypeFailure for %s', async (_case, args) => {
        await expect(Reflect.apply(Dedupe.forget, undefined, [args])).rejects.toBeInstanceOf(TypeFailure)
      })

      it('should reject with TypeFailure without a lock store', async () => {
        // Given:
        TsFoundation.setStore({ lock: undefined })

        // When:
        const forgotten = Dedupe.forget({
          key: 'o-1',
          shared,
        })

        // Then:
        await expect(forgotten).rejects.toBeInstanceOf(TypeFailure)
      })

    })

  })

  describe('when the args are invalid', () => {

    it.each<[string, unknown]>([
      ['no args', undefined],
      ['neither key nor entries', { ttl_ms: TTL_MS }],
      ['both key and entries', {
        entries: String,
        key: String,
        ttl_ms: TTL_MS,
      }],
      ['a key that is not a function', {
        key: 'id',
        ttl_ms: TTL_MS,
      }],
      ['no ttl_ms', { key: String }],
      ['a zero ttl_ms', {
        key: String,
        ttl_ms: 0,
      }],
      ['an empty shared', {
        key: String,
        shared: '',
        ttl_ms: TTL_MS,
      }],
      ['a fractional max_keys', {
        key: String,
        max_keys: 1.5,
        ttl_ms: TTL_MS,
      }],
      ['max_keys with shared', {
        key: String,
        max_keys: 10,
        shared: 'orders',
        ttl_ms: TTL_MS,
      }],
      ['a scope that is not a scope', {
        key: String,
        scope: { name: 'billing' },
        ttl_ms: TTL_MS,
      }],
    ])('should throw TypeFailure for %s', (_case, args) => {
      expect(() => Reflect.apply(Method.Dedupe, undefined, [args])).toThrow(TypeFailure)
      expect(() => Reflect.apply(Fn.Dedupe, undefined, [args])).toThrow(TypeFailure)
    })

  })

})

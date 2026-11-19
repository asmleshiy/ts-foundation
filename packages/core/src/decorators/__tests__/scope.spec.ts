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
  Broadcast,
  Fn,
  Method,
} from '..'
import { OperationCanceledIssue, TypeFailure } from '../../exceptions'
import { Logger, TsFoundation, TsFoundationScope } from '../../lifecycle'
import {
  MemoryBusStore,
  MemoryCacheStore,
  MemoryLockStore,
  MemoryQueueStore,
  MemoryRateStore,
} from '../../stores'
import { sleep } from '../../utils'

type Load = () => Promise<string>

const TTL_MS = 60_000
const PER_MS = 1_000

describe('the scope option', () => {

  let scope: TsFoundationScope
  let name: string
  let body: Mock
  let log: Mock
  let logger: Logger
  let value: string
  let gate: Promise<void>
  let release: () => void

  const load: Load = async (): Promise<string> => body()

  const blocked: Load = async (): Promise<string> => {
    body()
    await gate

    return value
  }

  beforeEach(() => {
    name = faker.string.alpha(8)
    scope = TsFoundation.newScope({ name })
    body = vi.fn()
    log = vi.fn()
    logger = { log }
    value = faker.string.alpha(10)
    gate = new Promise(resolve => { release = resolve })
    body.mockResolvedValue(value)
  })

  afterEach(async () => {
    release()
    await TsFoundation.dispose()
    TsFoundation.reset()
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.resetAllMocks()
  })

  describe('happy path', () => {

    describe('when a decorator names a scope', () => {

      it('should keep its result in the scope\'s cache store', async () => {
        // Given:
        const cache = new MemoryCacheStore()
        const global = new MemoryCacheStore()
        const set = vi.spyOn(cache, 'set')
        const globalSet = vi.spyOn(global, 'set')

        scope.setStore({ cache })
        TsFoundation.setStore({ cache: global })

        const sut = Fn.Instance({
          scope,
          shared: 'scope.load',
          ttl_ms: TTL_MS,
        })(load)

        // When:
        await sut()

        // Then:
        expect(set).toHaveBeenCalledOnce()
        expect(globalSet).not.toHaveBeenCalled()
      })

      it('should report to the scope\'s logger with its name', async () => {
        // Given:
        const global = vi.fn()

        TsFoundation.setLogger({ logger: { log: global } })
        scope.setLogger({ logger })
        body.mockRejectedValue(new Error(faker.lorem.sentence()))

        const sut = Fn.TryCatch({
          logging: true,
          scope,
        })(load)

        // When:
        await sut().catch(() => undefined)

        // Then:
        expect(log).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ scope: name }))
        expect(global).not.toHaveBeenCalled()
      })

      it('should broadcast on the scope\'s bus', async () => {
        // Given:
        const bus = new MemoryBusStore()
        const received = vi.fn()
        const channel = Broadcast.channel<string>(`scope.${ faker.string.alpha(8) }`)

        scope.setStore({ bus })
        Fn.BroadcastListener({
          channel,
          scope,
        })((message: string): unknown => received(message))
        await sleep(0)

        // When:
        await Fn.Broadcast({
          channel,
          scope,
        })(load)()

        // Then:
        await vi.waitFor(() => expect(received).toHaveBeenCalledExactlyOnceWith(value))
      })

    })

    describe('when a shared decorator names a scope', () => {

      let cache: MemoryCacheStore
      let lock: MemoryLockStore
      let queue: MemoryQueueStore
      let rate: MemoryRateStore

      beforeEach(() => {
        cache = new MemoryCacheStore()
        lock = new MemoryLockStore()
        queue = new MemoryQueueStore()
        rate = new MemoryRateStore()
        scope.setStore({
          cache,
          lock,
          queue,
          rate,
        })
      })

      it('should take the lock of Single from the scope', async () => {
        // Given:
        const acquire = vi.spyOn(lock, 'acquire')
        const sut = Fn.Single({
          error: true,
          scope,
          shared: 'scope.single',
        })(load)

        // When:
        await sut()

        // Then:
        expect(acquire).toHaveBeenCalledOnce()
      })

      it('should take the rate of Throttle from the scope', async () => {
        // Given:
        const take = vi.spyOn(rate, 'take')
        const sut = Fn.Throttle({
          scope,
          shared: 'scope.throttle',
        })(load)

        // When:
        await sut()

        // Then:
        expect(take).toHaveBeenCalledOnce()
      })

      it('should take the cache and the lock of Once from the scope', async () => {
        // Given:
        const get = vi.spyOn(cache, 'get')
        const acquire = vi.spyOn(lock, 'acquire')
        const sut = Fn.Once({
          scope,
          shared: 'scope.once',
        })(async (): Promise<void> => undefined)

        // When:
        await sut()

        // Then:
        expect(get).toHaveBeenCalled()
        expect(acquire).toHaveBeenCalledOnce()
      })

      it('should push and claim the BulkEmitter entries in the scope\'s queue', async () => {
        // Given:
        const push = vi.spyOn(queue, 'push')
        const claim = vi.spyOn(queue, 'claim')
        const sut = Fn.BulkEmitter<string>({
          per_ms: 1,
          scope,
          shared: 'scope.emitter',
        })(vi.fn<(entries: string[]) => Promise<void>>().mockResolvedValue(undefined))

        // When:
        await sut([value])

        // Then:
        expect(push).toHaveBeenCalledOnce()
        await vi.waitFor(() => expect(claim).toHaveBeenCalled())
      })

      it('should stop the shared BulkEmitter timer once the scope is disposed', async () => {
        // Given:
        vi.useFakeTimers()

        const claim = vi.spyOn(queue, 'claim')
        const sut = Fn.BulkEmitter<string>({
          per_ms: PER_MS,
          scope,
          shared: 'scope.emitter',
        })(vi.fn<(entries: string[]) => Promise<void>>().mockResolvedValue(undefined))

        await sut([value])

        // When:
        await TsFoundation.dispose(scope)
        await vi.advanceTimersByTimeAsync(PER_MS)

        // Then:
        expect(claim).not.toHaveBeenCalled()
      })

    })

    describe('when the scope has no store of a kind', () => {

      it('should use the global scope\'s', async () => {
        // Given:
        const cache = new MemoryCacheStore()
        const set = vi.spyOn(cache, 'set')

        TsFoundation.setStore({ cache })

        const sut = Fn.Instance({
          scope,
          shared: 'scope.load',
          ttl_ms: TTL_MS,
        })(load)

        // When:
        await sut()

        // Then:
        expect(set).toHaveBeenCalledOnce()
      })

    })

    describe('when the decorators are bound to a scope', () => {

      it('should pass the scope to every Method decorator', async () => {
        // Given:
        const cache = new MemoryCacheStore()
        const set = vi.spyOn(cache, 'set')

        scope.setStore({ cache })

        const { Method: Scoped } = scope

        class Target {

          @Scoped.Instance({
            shared: 'scope.target',
            ttl_ms: TTL_MS,
          })
          async load (): Promise<string> {
            return body()
          }

        }

        // When:
        await new Target().load()

        // Then:
        expect(set).toHaveBeenCalledOnce()
      })

      it('should pass the scope to every Fn wrapper', async () => {
        // Given:
        const cache = new MemoryCacheStore()
        const set = vi.spyOn(cache, 'set')

        scope.setStore({ cache })

        const sut = scope.Fn.Instance({
          shared: 'scope.load',
          ttl_ms: TTL_MS,
        })(load)

        // When:
        await sut()

        // Then:
        expect(set).toHaveBeenCalledOnce()
      })

      it('should let the args name another scope', async () => {
        // Given:
        const cache = new MemoryCacheStore()
        const set = vi.spyOn(cache, 'set')
        const other = TsFoundation
          .newScope({ name: faker.string.alpha(8) })
          .setStore({ cache })

        scope.setStore({ cache: new MemoryCacheStore() })

        const sut = scope.Fn.Instance({
          scope: other,
          shared: 'scope.load',
          ttl_ms: TTL_MS,
        })(load)

        // When:
        await sut()

        // Then:
        expect(set).toHaveBeenCalledOnce()
      })

      it('should run a decorator called without args', async () => {
        // Given:
        const sut = scope.Fn.Retry()(load)

        // When:
        const result = await sut()

        // Then:
        expect(result).toBe(value)
      })

      it('should keep Once local with the scope only', async () => {
        // Given:
        const run = vi.fn(async (): Promise<void> => undefined)
        const sut = scope.Fn.Once()(run)

        // When:
        await sut()
        await sut()

        // Then:
        expect(run).toHaveBeenCalledOnce()
      })

      it('should hold every decorator of Method and Fn', () => {
        expect(Object.keys(scope.Method)).toEqual(Object.keys(Method))
        expect(Object.keys(scope.Fn)).toEqual(Object.keys(Fn))
      })

      it('should give the same bound decorators on each read', () => {
        expect(scope.Method).toBe(scope.Method)
      })

    })

  })

  describe('edge cases', () => {

    describe('when a scope is disposed', () => {

      it('should cancel the queued Throttle calls of that scope only', async () => {
        // Given:
        const args = {
          concurrency: 1,
          timeout_ms: TTL_MS,
        }
        const sut = Fn.Throttle({
          ...args,
          scope,
        })(blocked)
        const other = Fn.Throttle(args)(blocked)

        void sut()
        void other()

        const queued = sut()
        const kept = other()
        const canceled = expect(queued).rejects.toBeInstanceOf(OperationCanceledIssue)

        // When:
        await TsFoundation.dispose(scope)

        // Then:
        await canceled
        release()
        await expect(kept).resolves.toBe(value)
      })

      it('should send the BulkEmitter buffer of that scope', async () => {
        // Given:
        const send = vi.fn<(entries: string[]) => Promise<void>>().mockResolvedValue(undefined)
        const entries = [faker.string.alpha(5)]
        const sut = Fn.BulkEmitter<string>({
          per_ms: TTL_MS,
          scope,
        })(send)
        const call = sut(entries)

        // When:
        await TsFoundation.dispose(scope)

        // Then:
        await call
        expect(send).toHaveBeenCalledExactlyOnceWith(entries)
      })

      it('should stop the listeners of that scope', async () => {
        // Given:
        const bus = new MemoryBusStore()
        const received = vi.fn()
        const channel = Broadcast.channel<string>(`scope.${ faker.string.alpha(8) }`)

        scope.setStore({ bus })
        Fn.BroadcastListener({
          channel,
          scope,
        })((message: string): unknown => received(message))
        await sleep(0)

        // When:
        await TsFoundation.dispose(scope)
        await bus.publish({
          channel: channel.name,
          message: JSON.stringify({ data: value }),
        })
        await sleep(10)

        // Then:
        expect(received).not.toHaveBeenCalled()
      })

    })

  })

  describe('error paths', () => {

    describe('when the scope lacks a store a shared decorator needs', () => {

      it.each<[string, () => () => Promise<unknown>]>([
        ['Instance', () => Fn.Instance({
          scope,
          shared: 'scope.load',
          ttl_ms: TTL_MS,
        })(load)],
        ['Single', () => Fn.Single({
          error: true,
          scope,
          shared: 'scope.load',
        })(load)],
        ['Throttle', () => Fn.Throttle({
          scope,
          shared: 'scope.load',
        })(load)],
        ['Once', () => Fn.Once({
          scope,
          shared: 'scope.load',
        })(async (): Promise<void> => undefined)],
        ['BulkEmitter', () => {
          const send = Fn.BulkEmitter<string>({
            scope,
            shared: 'scope.load',
          })(vi.fn<(entries: string[]) => Promise<void>>().mockResolvedValue(undefined))

          return async (): Promise<string> => {
            await send([value])

            return value
          }
        }],
        ['Broadcast', () => Fn.Broadcast({
          channel: Broadcast.channel<string>('scope.load'),
          scope,
        })(load)],
      ])('should name the scope when %s rejects', async (_decorator, build) => {
        // When:
        const call = build()()

        // Then:
        await expect(call).rejects.toThrow(new RegExp(`scope '${ name }'`))
      })

    })

    describe('when the scope option is not a scope', () => {

      it.each<[string, () => unknown]>([
        // @ts-expect-error a scope comes from TsFoundation.newScope
        ['Retry', () => Method.Retry({ scope: {} })],
        // @ts-expect-error a scope comes from TsFoundation.newScope
        ['Once', () => Method.Once({ scope: {} })],
        // @ts-expect-error a scope comes from TsFoundation.newScope
        ['TryCatch', () => Method.TryCatch({ scope: {} })],
        // @ts-expect-error a scope comes from TsFoundation.newScope
        ['BroadcastListener', () => Method.BroadcastListener({ channel: Broadcast.channel('scope.load'), scope: {} })],
      ])('should throw TypeFailure in %s', (_decorator, create) => {
        expect(create).toThrow(TypeFailure)
      })

    })

  })

})

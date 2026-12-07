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
  BroadcastChannel,
  Fn,
  Method,
} from '..'
import {
  NotFoundFailure,
  OperationCanceledIssue,
  RuntimeFailure,
  StoreFailure,
  TypeFailure,
} from '../../exceptions'
import { TsFoundation } from '../../lifecycle'
import { Resolve } from '../../operators'
import { BusUnsubscribe, MemoryBusStore } from '../../stores'
import { sleep } from '../../utils'

import { contextOf } from './context'

type User = {
  id: string
  name: string
}

type Initializer = (this: object) => void

type Welcome = (this: object, message: User) => unknown

const SETTLE_MS = 20

describe('Method.Broadcast', () => {

  let bus: MemoryBusStore
  let log: Mock
  let received: Mock
  let body: Mock
  let user: User
  let channel: BroadcastChannel<User>

  const listenFn = (group?: string): (message: User) => unknown => Fn.BroadcastListener({
    channel,
    ...group === undefined ? {} : { group },
  })((message: User): unknown => received(message))

  const publisherOf = (target: BroadcastChannel<User>): () => Promise<User> =>
    Fn.Broadcast({ channel: target })(async (): Promise<User> => body())

  const poolFn = (concurrency?: number): (message: User) => unknown => Fn.BroadcastListener({
    channel,
    concurrency,
    group: faker.string.alpha(10),
  })((message: User): unknown => received(message))

  const usersOf = (count: number): User[] => faker.helpers.multiple(() => ({
    id: faker.string.uuid(),
    name: faker.person.fullName(),
  }), { count })

  const publishAll = async (users: readonly User[]): Promise<void> => {
    const publish = publisherOf(channel)

    users.forEach(next => body.mockResolvedValueOnce(next))
    await Promise.all(users.map(async () => publish()))
  }

  const hold = (): Array<() => void> => {
    const releases: Array<() => void> = []

    received.mockImplementation(async () => new Promise<void>(resolve => {
      releases.push(resolve)
    }))

    return releases
  }

  beforeEach(() => {
    bus = new MemoryBusStore()
    log = vi.fn()
    received = vi.fn()
    body = vi.fn()
    user = {
      id: faker.string.uuid(),
      name: faker.person.fullName(),
    }
    channel = Broadcast.channel<User>(`users.${ faker.string.alpha(10) }`)
    body.mockResolvedValue(user)
    TsFoundation
      .setLogger({ logger: { log } })
      .setStore({ bus })
  })

  afterEach(async () => {
    await TsFoundation.dispose()
    TsFoundation.reset()
    vi.restoreAllMocks()
    vi.resetAllMocks()
  })

  describe('happy path', () => {

    describe('when the method resolves', () => {

      it('should hand its result to a listener of the channel', async () => {
        // Given:
        listenFn()

        class Users {

          @Method.Broadcast({ channel })
          async create (): Promise<User> {
            return body()
          }

        }

        await sleep(SETTLE_MS)

        // When:
        await new Users().create()

        // Then:
        await vi.waitFor(() => expect(received).toHaveBeenCalledExactlyOnceWith(user))
      })

      it('should resolve to its result', async () => {
        // Given:
        const sut = publisherOf(channel)

        // When:
        const result = sut()

        // Then:
        await expect(result).resolves.toBe(user)
      })

      it('should publish an envelope with the channel, the data and the send time', async () => {
        // Given:
        const publish = vi.spyOn(bus, 'publish')
        const sut = publisherOf(channel)

        // When:
        await sut()

        // Then:
        expect(JSON.parse(publish.mock.calls[0]?.[0].message ?? '')).toEqual({
          channel: channel.name,
          data: user,
          sent_at: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
        })
      })

    })

    describe('when the method resolves to undefined', () => {

      it('should hand undefined to the listener', async () => {
        // Given:
        body.mockResolvedValue(undefined)
        listenFn()
        await sleep(SETTLE_MS)

        // When:
        await publisherOf(channel)()

        // Then:
        await vi.waitFor(() => expect(received).toHaveBeenCalledExactlyOnceWith(undefined))
      })

    })

    describe('when a static method listens', () => {

      it('should be called with each message', async () => {
        // Given:
        const target = channel

        class Mailer {

          @Method.BroadcastListener({ channel: target })
          static async welcome (message: User): Promise<void> {
            received(message)
          }

        }

        await sleep(SETTLE_MS)

        // When:
        await publisherOf(channel)()

        // Then:
        await vi.waitFor(() => expect(received).toHaveBeenCalledExactlyOnceWith(user))
        expect(Mailer.welcome).toBeTypeOf('function')
      })

    })

    describe('when an instance method listens under standard decorators', () => {

      let initializers: Initializer[]

      const decorateStandard = (): Welcome => {
        const welcome: Welcome = function (this: object, message: User): unknown {
          return received(this, message)
        }

        return Method.BroadcastListener({ channel })(welcome, {
          ...contextOf('welcome', welcome),
          addInitializer: (initializer: Initializer): void => {
            initializers.push(initializer)
          },
        })
      }

      beforeEach(() => {
        initializers = []
      })

      it('should be called with each message on the instance', async () => {
        // Given:
        const instance = { id: faker.string.uuid() }

        decorateStandard()
        initializers[0]?.call(instance)
        await sleep(SETTLE_MS)

        // When:
        await publisherOf(channel)()

        // Then:
        await vi.waitFor(() => expect(received).toHaveBeenCalledExactlyOnceWith(instance, user))
      })

      it('should stop once the instance is disposed', async () => {
        // Given:
        const instance = { id: faker.string.uuid() }

        decorateStandard()
        initializers[0]?.call(instance)
        await sleep(SETTLE_MS)

        // When:
        await TsFoundation.dispose(instance)
        await publisherOf(channel)()
        await sleep(SETTLE_MS)

        // Then:
        expect(received).not.toHaveBeenCalled()
      })

      it('should keep the method callable', () => {
        // Given:
        const instance = { id: faker.string.uuid() }
        const sut = decorateStandard()

        // When:
        sut.call(instance, user)

        // Then:
        expect(received).toHaveBeenCalledExactlyOnceWith(instance, user)
      })

    })

    describe('when a function listens', () => {

      it('should return a wrapper of the same name that calls it', () => {
        // Given:
        const welcome = (message: User): unknown => received(message)

        // When:
        const sut = Fn.BroadcastListener({ channel })(welcome)

        sut(user)

        // Then:
        expect(sut.name).toBe('welcome')
        expect(received).toHaveBeenCalledExactlyOnceWith(user)
      })

      it('should stop once the wrapper is disposed', async () => {
        // Given:
        const sut = listenFn()

        await sleep(SETTLE_MS)

        // When:
        await TsFoundation.dispose(sut)
        await publisherOf(channel)()
        await sleep(SETTLE_MS)

        // Then:
        expect(received).not.toHaveBeenCalled()
      })

    })

    describe('when listeners share a group', () => {

      it('should hand each message to one of them', async () => {
        // Given:
        const group = faker.string.alpha(10)

        listenFn(group)
        listenFn(group)
        await sleep(SETTLE_MS)

        // When:
        await publisherOf(channel)()
        await sleep(SETTLE_MS)

        // Then:
        expect(received).toHaveBeenCalledExactlyOnceWith(user)
      })

    })

    describe('when a group listener has concurrency', () => {

      it('should handle so many messages at once, taking the next as one settles', async () => {
        // Given:
        const concurrency = faker.number.int({ min: 2, max: 4 })
        const releases = hold()

        poolFn(concurrency)
        await sleep(SETTLE_MS)
        await publishAll(usersOf(concurrency + 1))
        await vi.waitFor(() => expect(received).toHaveBeenCalledTimes(concurrency))

        // When:
        releases[0]?.()

        // Then:
        await vi.waitFor(() => expect(received).toHaveBeenCalledTimes(concurrency + 1))
      })

      it('should NOT start more than so many at once', async () => {
        // Given:
        const concurrency = faker.number.int({ min: 2, max: 4 })

        hold()
        poolFn(concurrency)
        await sleep(SETTLE_MS)

        // When:
        await publishAll(usersOf(concurrency + 1))
        await sleep(SETTLE_MS)

        // Then:
        expect(received).toHaveBeenCalledTimes(concurrency)
      })

      it('should handle each message once', async () => {
        // Given:
        const users = usersOf(faker.number.int({ min: 5, max: 10 }))

        poolFn(faker.number.int({ min: 2, max: 4 }))
        await sleep(SETTLE_MS)

        // When:
        await publishAll(users)
        await vi.waitFor(() => expect(received).toHaveBeenCalledTimes(users.length))
        await sleep(SETTLE_MS)

        // Then:
        expect(received.mock.calls.map(([message]) => message)).toEqual(expect.arrayContaining(users))
        expect(received).toHaveBeenCalledTimes(users.length)
      })

      it('should stop every member once disposed', async () => {
        // Given:
        const sut = poolFn(faker.number.int({ min: 2, max: 4 }))
        const unsubscribes = vi.fn()
        const subscribe = bus.subscribe.bind(bus)

        vi.spyOn(bus, 'subscribe').mockImplementation(async args => {
          const stop = await subscribe(args)

          return async () => {
            unsubscribes()
            await stop()
          }
        })
        TsFoundation.setStore({ bus: undefined })
        TsFoundation.setStore({ bus })
        await sleep(SETTLE_MS)

        // When:
        await TsFoundation.dispose(sut)
        await publishAll(usersOf(2))
        await sleep(SETTLE_MS)

        // Then:
        expect(received).not.toHaveBeenCalled()
      })

    })

  })

  describe('edge cases', () => {

    describe('when a group listener has concurrency 1 or none', () => {

      it.each([1, undefined])('should handle one message at a time with %s', async concurrency => {
        // Given:
        const releases = hold()

        poolFn(concurrency)
        await sleep(SETTLE_MS)
        await publishAll(usersOf(2))
        await sleep(SETTLE_MS)

        expect(received).toHaveBeenCalledOnce()

        // When:
        releases[0]?.()

        // Then:
        await vi.waitFor(() => expect(received).toHaveBeenCalledTimes(2))
      })

    })

    describe('when the bus is registered after the publish', () => {

      it('should run the method, then publish once it is registered, in call order', async () => {
        // Given:
        const second: User = {
          id: faker.string.uuid(),
          name: faker.person.fullName(),
        }
        const publish = vi.spyOn(bus, 'publish')
        const sut = publisherOf(channel)

        body.mockResolvedValueOnce(user).mockResolvedValueOnce(second)
        TsFoundation.setStore({ bus: undefined })

        const results = Promise.all([sut(), sut()])

        await sleep(SETTLE_MS)

        // When:
        TsFoundation.setStore({ bus })

        // Then:
        await expect(results).resolves.toEqual([user, second])
        expect(body).toHaveBeenCalledTimes(2)
        expect(publish.mock.calls.map(([{ message }]) => JSON.parse(message).data)).toEqual([user, second])
      })

      it('should NOT publish before it is registered', async () => {
        // Given:
        const publish = vi.spyOn(bus, 'publish')

        TsFoundation.setStore({ bus: undefined })

        // When:
        void publisherOf(channel)().catch(Resolve.asVoid)
        await sleep(SETTLE_MS)

        // Then:
        expect(body).toHaveBeenCalledOnce()
        expect(publish).not.toHaveBeenCalled()
      })

    })

    describe('when the bus is registered after the listener', () => {

      it('should listen once it is registered', async () => {
        // Given:
        TsFoundation.setStore({ bus: undefined })
        listenFn()

        // When:
        TsFoundation.setStore({ bus })
        await sleep(SETTLE_MS)
        await publisherOf(channel)()

        // Then:
        await vi.waitFor(() => expect(received).toHaveBeenCalledExactlyOnceWith(user))
      })

      it('should NOT subscribe when disposed before', async () => {
        // Given:
        const subscribe = vi.spyOn(bus, 'subscribe')

        TsFoundation.setStore({ bus: undefined })

        const sut = listenFn()

        await TsFoundation.dispose(sut)

        // When:
        TsFoundation.setStore({ bus })

        // Then:
        expect(subscribe).not.toHaveBeenCalled()
      })

    })

    describe('when disposed while the subscription is pending', () => {

      it('should stop the subscription once it is made', async () => {
        // Given:
        const stop = vi.fn<BusUnsubscribe>()
        let subscribed: (unsubscribe: BusUnsubscribe) => void = () => undefined

        vi.spyOn(bus, 'subscribe').mockReturnValue(new Promise(resolve => { subscribed = resolve }))

        const sut = listenFn()

        // When:
        await TsFoundation.dispose(sut)
        subscribed(stop)
        await sleep(SETTLE_MS)

        // Then:
        expect(stop).toHaveBeenCalledOnce()
      })

    })

    describe('when a message is not an envelope', () => {

      it.each(['not json', '42', '[1]', 'null'])('should skip %j', async message => {
        // Given:
        listenFn()
        await sleep(SETTLE_MS)

        // When:
        await bus.publish({
          channel: channel.name,
          message,
        })
        await sleep(SETTLE_MS)

        // Then:
        expect(received).not.toHaveBeenCalled()
      })

    })

    describe('when the method rejects', () => {

      it('should publish nothing', async () => {
        // Given:
        const publish = vi.spyOn(bus, 'publish')

        body.mockRejectedValue(new Error(faker.lorem.sentence()))

        // When:
        const result = publisherOf(channel)()

        // Then:
        await expect(result).rejects.toBeInstanceOf(Error)
        expect(publish).not.toHaveBeenCalled()
      })

    })

  })

  describe('error paths', () => {

    describe('when a listener rejects', () => {

      it('should report a RuntimeFailure without the data and go on with the next message', async () => {
        // Given:
        const error = new Error(faker.lorem.sentence())

        received.mockRejectedValueOnce(error)
        listenFn()
        await sleep(SETTLE_MS)

        // When:
        await publisherOf(channel)()
        await publisherOf(channel)()

        // Then:
        await vi.waitFor(() => expect(received).toHaveBeenCalledTimes(2))
        expect(log).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
          args: undefined,
          cause: error,
          level: 'error',
          name: RuntimeFailure.name,
          scope: 'global',
          sender: 'unknown',
        }))
      })

      it('should report an issue as thrown, named after the class and method', async () => {
        // Given:
        const issue = new NotFoundFailure()
        const target = channel

        received.mockRejectedValueOnce(issue)

        class Mailer {

          @Method.BroadcastListener({ channel: target })
          static async welcome (message: User): Promise<void> {
            await received(message)
          }

        }

        await sleep(SETTLE_MS)

        // When:
        await publisherOf(channel)()

        // Then:
        await vi.waitFor(() => expect(log).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
          level: 'error',
          method: 'welcome',
          name: issue.name,
          sender: 'Mailer',
        })))
        expect(Mailer.welcome).toBeTypeOf('function')
      })

      it('should NOT report again what a TryCatch under it reported', async () => {
        // Given:
        received.mockRejectedValueOnce(new Error(faker.lorem.sentence()))
        Fn.BroadcastListener({ channel })(Fn.TryCatch({ logging: { warn: true } })(
          async (message: User): Promise<unknown> => received(message),
        ))
        await sleep(SETTLE_MS)

        // When:
        await publisherOf(channel)()

        // Then:
        await vi.waitFor(() => expect(received).toHaveBeenCalledOnce())
        await sleep(SETTLE_MS)
        expect(log).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ level: 'warn' }))
      })

      it('should report nothing when a TryCatch under it resolves', async () => {
        // Given:
        received.mockRejectedValueOnce(new Error(faker.lorem.sentence()))
        Fn.BroadcastListener({ channel })(Fn.TryCatch({ resolve: () => undefined })(
          async (message: User): Promise<unknown> => received(message),
        ))
        await sleep(SETTLE_MS)

        // When:
        await publisherOf(channel)()

        // Then:
        await vi.waitFor(() => expect(received).toHaveBeenCalledOnce())
        await sleep(SETTLE_MS)
        expect(log).not.toHaveBeenCalled()
      })

      it('should report nothing for a canceled issue', async () => {
        // Given:
        received.mockRejectedValueOnce(new OperationCanceledIssue())
        listenFn()
        await sleep(SETTLE_MS)

        // When:
        await publisherOf(channel)()

        // Then:
        await vi.waitFor(() => expect(received).toHaveBeenCalledOnce())
        await sleep(SETTLE_MS)
        expect(log).not.toHaveBeenCalled()
      })

    })

    describe('when publishing fails', () => {

      it('should resolve to the result and report a StoreFailure', async () => {
        // Given:
        vi.spyOn(bus, 'publish').mockRejectedValue(new Error(faker.lorem.sentence()))

        // When:
        const result = await publisherOf(channel)()

        // Then:
        expect(result).toBe(user)
        expect(log).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ name: StoreFailure.name }))
      })

    })

    describe('when subscribing fails', () => {

      it('should report a StoreFailure', async () => {
        // Given:
        vi.spyOn(bus, 'subscribe').mockRejectedValue(new Error(faker.lorem.sentence()))

        // When:
        listenFn()
        await sleep(SETTLE_MS)

        // Then:
        expect(log).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ name: StoreFailure.name }))
      })

    })

    describe('when a call waiting for the bus store is canceled', () => {

      it('should reject with OperationCanceledIssue once its signal aborts, publishing nothing', async () => {
        // Given:
        const controller = new AbortController()
        const publish = vi.spyOn(bus, 'publish')
        const sut = Fn.Broadcast({ channel })(async (signal: AbortSignal): Promise<User> => body(signal))

        TsFoundation.setStore({ bus: undefined })

        const result = sut(controller.signal)

        await sleep(SETTLE_MS)

        // When:
        controller.abort()

        // Then:
        await expect(result).rejects.toBeInstanceOf(OperationCanceledIssue)
        TsFoundation.setStore({ bus })
        await sleep(SETTLE_MS)
        expect(publish).not.toHaveBeenCalled()
      })

      it('should reject with OperationCanceledIssue on TsFoundation.dispose(), publishing nothing', async () => {
        // Given:
        const publish = vi.spyOn(bus, 'publish')

        TsFoundation.setStore({ bus: undefined })

        const result = publisherOf(channel)()

        await sleep(SETTLE_MS)

        // When:
        await TsFoundation.dispose()

        // Then:
        await expect(result).rejects.toBeInstanceOf(OperationCanceledIssue)
        TsFoundation.setStore({ bus })
        await sleep(SETTLE_MS)
        expect(publish).not.toHaveBeenCalled()
      })

      it('should reject with OperationCanceledIssue on disposing its scope', async () => {
        // Given:
        const scope = TsFoundation.newScope({ name: faker.string.alpha(10) })
        const sut = Fn.Broadcast({
          channel,
          scope,
        })(async (): Promise<User> => body())

        TsFoundation.setStore({ bus: undefined })

        const result = sut()

        await sleep(SETTLE_MS)

        // When:
        await TsFoundation.dispose(scope)

        // Then:
        await expect(result).rejects.toBeInstanceOf(OperationCanceledIssue)
      })

      it('should reject at once when its signal has already aborted', async () => {
        // Given:
        const controller = new AbortController()
        const sut = Fn.Broadcast({ channel })(async (signal: AbortSignal): Promise<User> => body(signal))

        TsFoundation.setStore({ bus: undefined })
        controller.abort()

        // When:
        const result = sut(controller.signal)

        // Then:
        await expect(result).rejects.toBeInstanceOf(OperationCanceledIssue)
      })

    })

    describe('when the result cannot be encoded', () => {

      it('should reject with TypeFailure', async () => {
        // Given:
        body.mockResolvedValue(BigInt(faker.number.int()))

        // When:
        const result = publisherOf(channel)()

        // Then:
        await expect(result).rejects.toBeInstanceOf(TypeFailure)
      })

    })

    describe('when a channel name is invalid', () => {

      it.each(['', 'users.{created}', 'users}'])('should throw TypeFailure for %j', name => {
        expect(() => Broadcast.channel(name)).toThrow(TypeFailure)
      })

    })

    describe('when the args hold no channel', () => {

      it.each<[string, () => unknown]>([
        // @ts-expect-error a channel is required
        ['Broadcast', () => Method.Broadcast({})],
        // @ts-expect-error a channel is required
        ['BroadcastListener', () => Method.BroadcastListener({})],
      ])('should throw TypeFailure in %s', (_name, create) => {
        expect(create).toThrow(TypeFailure)
      })

    })

    describe('when a group is empty', () => {

      it('should throw TypeFailure', () => {
        expect(() => Method.BroadcastListener({
          channel,
          group: '',
        })).toThrow(TypeFailure)
      })

    })

    describe('when concurrency is not a positive integer', () => {

      it.each<[string, unknown]>([
        ['zero', 0],
        ['negative', -1],
        ['a fraction', 1.5],
        ['NaN', Number.NaN],
        ['a string', '2'],
      ])('should throw TypeFailure for %s', (_case, concurrency) => {
        // When:
        const create = (): unknown => Reflect.apply(Method.BroadcastListener, undefined, [{
          channel,
          concurrency,
          group: faker.string.alpha(10),
        }])

        // Then:
        expect(create).toThrow(TypeFailure)
      })

    })

    describe('when concurrency is set without a group', () => {

      it('should throw TypeFailure', () => {
        expect(() => Method.BroadcastListener({
          channel,
          concurrency: 2,
        })).toThrow(TypeFailure)
      })

    })

  })

})

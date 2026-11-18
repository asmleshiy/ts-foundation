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
import { StoreFailure, TypeFailure } from '../../exceptions'
import { TsFoundation } from '../../lifecycle'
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
    TsFoundation.setup({
      logger: { log },
      stores: { bus },
    })
  })

  afterEach(async () => {
    await TsFoundation.dispose()
    TsFoundation.setup({
      logger: undefined,
      stores: { bus: undefined },
    })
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

  })

  describe('edge cases', () => {

    describe('when the bus is registered after the listener', () => {

      it('should listen once it is registered', async () => {
        // Given:
        TsFoundation.setup({ stores: { bus: undefined } })
        listenFn()

        // When:
        TsFoundation.setup({ stores: { bus } })
        await sleep(SETTLE_MS)
        await publisherOf(channel)()

        // Then:
        await vi.waitFor(() => expect(received).toHaveBeenCalledExactlyOnceWith(user))
      })

      it('should NOT subscribe when disposed before', async () => {
        // Given:
        const subscribe = vi.spyOn(bus, 'subscribe')

        TsFoundation.setup({ stores: { bus: undefined } })

        const sut = listenFn()

        await TsFoundation.dispose(sut)

        // When:
        TsFoundation.setup({ stores: { bus } })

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

    describe('when a listener rejects', () => {

      it('should go on with the next message without reporting it', async () => {
        // Given:
        received.mockRejectedValueOnce(new Error(faker.lorem.sentence()))
        listenFn()
        await sleep(SETTLE_MS)

        // When:
        await publisherOf(channel)()
        await publisherOf(channel)()

        // Then:
        await vi.waitFor(() => expect(received).toHaveBeenCalledTimes(2))
        expect(log).not.toHaveBeenCalled()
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

    describe('when no bus store is registered', () => {

      it('should reject with TypeFailure without running the method', async () => {
        // Given:
        TsFoundation.setup({ stores: { bus: undefined } })

        // When:
        const result = publisherOf(channel)()

        // Then:
        await expect(result).rejects.toBeInstanceOf(TypeFailure)
        expect(body).not.toHaveBeenCalled()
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

  })

})

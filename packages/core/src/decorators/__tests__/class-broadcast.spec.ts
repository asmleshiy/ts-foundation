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
  Class,
  Fn,
  Method,
} from '..'
import { TsFoundation } from '../../lifecycle'
import { MemoryBusStore } from '../../stores'
import { sleep } from '../../utils'

type User = {
  id: string
}

const SETTLE_MS = 20

describe('Class.BroadcastListeners', () => {

  let bus: MemoryBusStore
  let received: Mock
  let user: User
  let channel: BroadcastChannel<User>

  const publish = async (): Promise<void> => {
    await Fn.Broadcast({ channel })(async (): Promise<User> => user)()
  }

  const settle = (): Promise<void> => sleep(SETTLE_MS)

  beforeEach(() => {
    bus = new MemoryBusStore()
    received = vi.fn()
    user = { id: faker.string.uuid() }
    channel = Broadcast.channel<User>(`users.${ faker.string.alpha(10) }`)
    TsFoundation.setup({ stores: { bus } })
  })

  afterEach(async () => {
    await TsFoundation.dispose()
    TsFoundation.setup({ stores: { bus: undefined } })
    vi.resetAllMocks()
  })

  describe('happy path', () => {

    describe('when a marked class is instantiated', () => {

      it('should call the instance\'s listener with each message', async () => {
        // Given:
        const target = channel

        @Class.BroadcastListeners()
        class Mailer {

          @Method.BroadcastListener({ channel: target })
          async welcome (message: User): Promise<void> {
            received(this, message)
          }

        }

        const sut = new Mailer()

        await settle()

        // When:
        await publish()

        // Then:
        await vi.waitFor(() => expect(received).toHaveBeenCalledExactlyOnceWith(sut, user))
      })

      it('should make every instance listen', async () => {
        // Given:
        const target = channel

        @Class.BroadcastListeners()
        class Mailer {

          @Method.BroadcastListener({ channel: target })
          async welcome (message: User): Promise<void> {
            received(message)
          }

        }

        void new Mailer()
        void new Mailer()
        await settle()

        // When:
        await publish()

        // Then:
        await vi.waitFor(() => expect(received).toHaveBeenCalledTimes(2))
      })

      it('should keep the class\'s name, constructor and type', () => {
        // Given:
        const name = faker.person.fullName()
        const target = channel

        @Class.BroadcastListeners()
        class Mailer {

          constructor (readonly sender: string) {}

          @Method.BroadcastListener({ channel: target })
          async welcome (message: User): Promise<void> {
            received(message)
          }

        }

        // When:
        const sut = new Mailer(name)

        // Then:
        expect(Mailer.name).toBe('Mailer')
        expect(sut).toBeInstanceOf(Mailer)
        expect(sut.sender).toBe(name)
      })

    })

    describe('when a parent class has listeners', () => {

      it('should make an instance of an unmarked child listen', async () => {
        // Given:
        const target = channel

        @Class.BroadcastListeners()
        class Mailer {

          @Method.BroadcastListener({ channel: target })
          async welcome (message: User): Promise<void> {
            received(message)
          }

        }

        class AdminMailer extends Mailer {}

        void new AdminMailer()
        await settle()

        // When:
        await publish()

        // Then:
        await vi.waitFor(() => expect(received).toHaveBeenCalledOnce())
      })

      it('should subscribe an instance of a marked child once', async () => {
        // Given:
        const target = channel

        @Class.BroadcastListeners()
        class Mailer {

          @Method.BroadcastListener({ channel: target })
          async welcome (message: User): Promise<void> {
            received(message)
          }

        }

        @Class.BroadcastListeners()
        class AdminMailer extends Mailer {}

        void new AdminMailer()
        await settle()

        // When:
        await publish()
        await settle()

        // Then:
        expect(received).toHaveBeenCalledOnce()
      })

    })

  })

  describe('edge cases', () => {

    describe('when a child class adds a listener', () => {

      it('should NOT make an instance of the parent listen with it', async () => {
        // Given:
        const target = channel

        @Class.BroadcastListeners()
        class Mailer {

          @Method.BroadcastListener({ channel: target })
          async welcome (message: User): Promise<void> {
            received('welcome', message)
          }

        }

        @Class.BroadcastListeners()
        class AdminMailer extends Mailer {

          @Method.BroadcastListener({ channel: target })
          async audit (message: User): Promise<void> {
            received('audit', message)
          }

        }

        void new Mailer()
        await settle()

        // When:
        await publish()
        await settle()

        // Then:
        expect(received).toHaveBeenCalledExactlyOnceWith('welcome', user)
        expect(AdminMailer.name).toBe('AdminMailer')
      })

    })

    describe('when a class is marked after other listeners started', () => {

      it('should leave their disposal to their own owners', async () => {
        // Given:
        const target = channel
        const sut = Fn.BroadcastListener({ channel })((message: User): unknown => received(message))

        @Class.BroadcastListeners()
        class Mailer {

          @Method.BroadcastListener({ channel: target })
          async welcome (): Promise<void> {
            return undefined
          }

        }

        await settle()

        // When:
        await TsFoundation.dispose(sut)
        await publish()
        await settle()

        // Then:
        expect(received).not.toHaveBeenCalled()
        expect(Mailer.name).toBe('Mailer')
      })

    })

    describe('when an instance is disposed', () => {

      it('should stop its listeners only', async () => {
        // Given:
        const target = channel

        @Class.BroadcastListeners()
        class Mailer {

          @Method.BroadcastListener({ channel: target })
          async welcome (message: User): Promise<void> {
            received(this, message)
          }

        }

        const sut = new Mailer()
        const kept = new Mailer()

        await settle()

        // When:
        await TsFoundation.dispose(sut)
        await publish()

        // Then:
        await vi.waitFor(() => expect(received).toHaveBeenCalledExactlyOnceWith(kept, user))
      })

    })

    describe('when a marked class is disposed', () => {

      it('should stop its static listeners', async () => {
        // Given:
        const target = channel

        @Class.BroadcastListeners()
        class Mailer {

          @Method.BroadcastListener({ channel: target })
          static async welcome (message: User): Promise<void> {
            received(message)
          }

        }

        await settle()

        // When:
        await TsFoundation.dispose(Mailer)
        await publish()
        await settle()

        // Then:
        expect(received).not.toHaveBeenCalled()
      })

    })

    describe('when the class is not marked', () => {

      it('should NOT make its instances listen', async () => {
        // Given:
        const target = channel

        class Mailer {

          @Method.BroadcastListener({ channel: target })
          async welcome (message: User): Promise<void> {
            received(message)
          }

        }

        void new Mailer()
        await settle()

        // When:
        await publish()
        await settle()

        // Then:
        expect(received).not.toHaveBeenCalled()
      })

    })

    describe('when used as a standard decorator', () => {

      it('should return the class unchanged', () => {
        // Given:
        class Mailer {}

        const context: ClassDecoratorContext<typeof Mailer> = {
          addInitializer: () => undefined,
          kind: 'class',
          metadata: {},
          name: 'Mailer',
        }

        // When:
        const sut = Class.BroadcastListeners()(Mailer, context)

        // Then:
        expect(sut).toBe(Mailer)
      })

    })

  })

})

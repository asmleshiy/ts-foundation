import { describe, expectTypeOf, it } from 'vitest'

import {
  Broadcast,
  BroadcastChannel,
  Fn,
  Method,
} from '..'

type User = {
  id: string
}

declare const UserCreated: BroadcastChannel<User>
declare const create: (name: string) => Promise<User>
declare const count: () => Promise<number>
declare const read: () => User
declare const welcome: (user: User) => Promise<void>
declare const tally: (total: number) => void

describe('Broadcast', () => {

  it('should type a channel by its message', () => {
    expectTypeOf(Broadcast.channel<User>('users.created')).toEqualTypeOf<BroadcastChannel<User>>()
  })

  it('should take an async method resolving to the channel\'s message', () => {
    class Users {

      @Method.Broadcast({ channel: UserCreated })
      async create (): Promise<User> {
        return { id: '' }
      }

    }

    expectTypeOf(new Users().create()).toEqualTypeOf<Promise<User>>()
    expectTypeOf(Fn.Broadcast({ channel: UserCreated })(create)).toEqualTypeOf<(name: string) => Promise<User>>()
  })

  it('should reject a method resolving to another type', () => {
    // @ts-expect-error the channel carries a User
    Fn.Broadcast({ channel: UserCreated })(count)

    // @ts-expect-error Broadcast takes an async method
    Fn.Broadcast({ channel: UserCreated })(read)
  })

  it('should take a listener of the channel\'s message', () => {
    class Mailer {

      @Method.BroadcastListener({
        channel: UserCreated,
        group: 'mailer',
      })
      async welcome (user: User): Promise<void> {
        expectTypeOf(user).toEqualTypeOf<User>()
      }

    }

    expectTypeOf(new Mailer().welcome).toEqualTypeOf<(user: User) => Promise<void>>()
    expectTypeOf(Fn.BroadcastListener({ channel: UserCreated })(welcome)).toEqualTypeOf<(user: User) => Promise<void>>()
  })

  it('should reject a listener of another message', () => {
    // @ts-expect-error the channel carries a User
    Fn.BroadcastListener({ channel: UserCreated })(tally)
  })

  it('should require a channel', () => {
    // @ts-expect-error a channel is required
    Method.Broadcast({})

    // @ts-expect-error a channel is required
    Fn.BroadcastListener({ group: 'mailer' })
  })

})

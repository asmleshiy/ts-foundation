import { describe, expectTypeOf, it } from 'vitest'

import {
  Broadcast,
  Fn,
  Method,
  TapEntry,
} from '..'
import { Issue } from '../../exceptions'

type Input = {
  sku: string
}

type User = {
  id: string
}

type Order = {
  id: string
  total: number
}

type OrderIn = {
  sku: string
  user_id: string
}

type OrderOut = {
  order_id: string
}

type OrderError = {
  code: string
}

const OrderJournal = Broadcast.channel<TapEntry<OrderIn, OrderOut, OrderError>>('orders.journal')

describe('Method.Tap', () => {

  it('should infer the entry from the picks and take a channel of it', () => {
    class Orders {

      @Method.Tap({
        channel: OrderJournal,
        error: (issue: Issue): OrderError => ({ code: issue.code }),
        in: (input: Input, user: User): OrderIn => ({ sku: input.sku, user_id: user.id }),
        out: (order: Order): OrderOut => ({ order_id: order.id }),
      })
      async place (input: Input, user: User): Promise<Order> {
        return Promise.resolve({ id: input.sku + user.id, total: 1 })
      }

    }

    expectTypeOf(new Orders().place).toEqualTypeOf<(input: Input, user: User) => Promise<Order>>()
  })

  it('should hand a sink the entry the picks make, narrowed on kind', () => {
    Method.Tap({
      in: (input: Input) => ({ sku: input.sku }),
      out: (order: Order) => ({ total: order.total }),
      sink: entry => {
        expectTypeOf(entry.call_id).toEqualTypeOf<string>()
        if (entry.kind === 'in') expectTypeOf(entry.data).toEqualTypeOf<{ sku: string }>()
        if (entry.kind === 'out') expectTypeOf(entry.data).toEqualTypeOf<{ total: number }>()
      },
    })
  })

  it('should reject a channel of other entries than the picks make', () => {
    Method.Tap({
      // @ts-expect-error the channel's out entries hold an order_id
      channel: OrderJournal,
      out: (order: Order) => ({ total: order.total }),
    })
  })

  it('should reject a sink of other entries than the picks make', () => {
    Method.Tap({
      out: (order: Order) => ({ total: order.total }),
      // @ts-expect-error the sink takes entries holding an order_id
      sink: (entry: TapEntry<never, OrderOut, never>) => entry,
    })
  })

  it('should reject a method whose arguments the picks cannot take', () => {
    class Orders {

      // @ts-expect-error in takes an Input
      @Method.Tap({
        in: (input: Input) => ({ sku: input.sku }),
        sink: () => undefined,
      })
      async place (id: number): Promise<Order> {
        return Promise.resolve({ id: String(id), total: 1 })
      }

    }

    expectTypeOf(Orders).toBeConstructibleWith()
  })

  it('should reject a method whose result out cannot take', () => {
    class Orders {

      // @ts-expect-error out takes an Order
      @Method.Tap({
        out: (order: Order) => ({ order_id: order.id }),
        sink: () => undefined,
      })
      async place (input: Input): Promise<string> {
        return Promise.resolve(input.sku)
      }

    }

    expectTypeOf(Orders).toBeConstructibleWith()
  })

  it('should reject a sync method', () => {
    class Orders {

      // @ts-expect-error Tap takes async methods only
      @Method.Tap({
        out: (order: Order) => ({ order_id: order.id }),
        sink: () => undefined,
      })
      place (input: Input): Order {
        return { id: input.sku, total: 1 }
      }

    }

    expectTypeOf(Orders).toBeConstructibleWith()
  })

  it('should take the picks of fewer arguments than the method', () => {
    class Orders {

      @Method.Tap({
        out: (order: Order) => ({ order_id: order.id }),
        sink: () => undefined,
      })
      async place (input: Input, user: User): Promise<Order> {
        return Promise.resolve({ id: input.sku + user.id, total: 1 })
      }

    }

    expectTypeOf(Orders).toBeConstructibleWith()
  })

  it('should give the picks the arguments named, leaving the entries unchecked', () => {
    Method.Tap<[Input, User], Order>({
      channel: OrderJournal,
      in: (input, user) => {
        expectTypeOf(input).toEqualTypeOf<Input>()
        expectTypeOf(user).toEqualTypeOf<User>()

        return { anything: true }
      },
    })
  })

  it('should check the picks against the entry types named', () => {
    Method.Tap<[Input, User], Order, OrderIn, OrderOut, OrderError>({
      channel: OrderJournal,
      // @ts-expect-error in makes an OrderIn
      in: (input: Input) => ({ sku: input.sku }),
    })
  })

  it('should take a channel of more kinds than the picks make', () => {
    Method.Tap({
      channel: OrderJournal,
      out: (order: Order): OrderOut => ({ order_id: order.id }),
    })
  })

  it('should take a sink of the entries of every kind for fewer picks', () => {
    Method.Tap({
      out: (order: Order): OrderOut => ({ order_id: order.id }),
      sink: (entry: TapEntry<OrderIn, OrderOut, OrderError>) => entry,
    })
  })

  it('should take either channel or sink, not both', () => {
    // @ts-expect-error channel and sink together
    Method.Tap({ channel: OrderJournal, out: (order: Order): OrderOut => ({ order_id: order.id }), sink: () => undefined })
  })

  it('should keep the type of a function Fn.Tap wraps', () => {
    const sut = Fn.Tap({
      out: (order: Order) => ({ order_id: order.id }),
      sink: () => undefined,
    })(async (input: Input): Promise<Order> => Promise.resolve({ id: input.sku, total: 1 }))

    expectTypeOf(sut).toEqualTypeOf<(input: Input) => Promise<Order>>()
  })

})

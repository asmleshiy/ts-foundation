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
  TapEntry,
} from '..'
import {
  Issue,
  NotFoundFailure,
  OperationCanceledIssue,
  RuntimeFailure,
  TypeFailure,
} from '../../exceptions'
import { TsFoundation } from '../../lifecycle'
import { MemoryBusStore } from '../../stores'
import { sleep } from '../../utils'

const SETTLE_MS = 20

type Input = {
  sku: string
  user_id: string
}

type Order = {
  id: string
  total: number
}

type Entry = TapEntry<{ sku: string }, { order_id: string }, { code: string }>

describe('Method.Tap', () => {

  let body: Mock<(input: Input) => Promise<Order>>
  let sink: Mock<(entry: Entry) => unknown>
  let log: Mock
  let input: Input
  let order: Order

  const record = (entry: Entry): unknown => sink(entry)

  class Orders {

    @Method.Tap({
      error: (issue: Issue) => ({ code: issue.code }),
      in: (next: Input) => ({ sku: next.sku }),
      out: (placed: Order) => ({ order_id: placed.id }),
      sink: record,
    })
    async place (next: Input): Promise<Order> {
      return body(next)
    }

    @Method.Tap({
      await: true,
      in: (next: Input) => ({ sku: next.sku }),
      out: (placed: Order) => ({ order_id: placed.id }),
      sink: record,
    })
    async placeAwaited (next: Input): Promise<Order> {
      return body(next)
    }

    @Method.Tap({
      out: (placed: Order) => placed.total > 0 ? { order_id: placed.id } : undefined,
      sink: record,
    })
    async placePaid (next: Input): Promise<Order> {
      return body(next)
    }

    @Method.Tap({
      in: (): { sku: string } => {
        throw new Error('no sku')
      },
      out: (placed: Order) => ({ order_id: placed.id }),
      sink: record,
    })
    async placeFailingPick (next: Input): Promise<Order> {
      return body(next)
    }

  }

  const entryOf = (kind: Entry['kind'], data: unknown, call_id: unknown = expect.any(String)): unknown => ({
    call_id,
    data,
    kind,
    method: expect.any(String),
    sender: 'Orders',
  })

  beforeEach(() => {
    body = vi.fn()
    sink = vi.fn()
    log = vi.fn()
    input = {
      sku: faker.string.alpha(8),
      user_id: faker.string.uuid(),
    }
    order = {
      id: faker.string.uuid(),
      total: faker.number.int({ max: 1_000, min: 1 }),
    }
    body.mockResolvedValue(order)
    TsFoundation.setLogger({ logger: { log } })
  })

  afterEach(async () => {
    await TsFoundation.dispose()
    TsFoundation.reset()
    vi.restoreAllMocks()
    vi.resetAllMocks()
  })

  describe('happy path', () => {

    describe('when the method resolves', () => {

      it('should resolve to its result, unchanged', async () => {
        // Given:
        const sut = new Orders()

        // When:
        const result = await sut.place(input)

        // Then:
        expect(result).toBe(order)
        expect(body).toHaveBeenCalledExactlyOnceWith(input)
      })

      it('should send the in entry, then the out entry, of one call_id', async () => {
        // Given:
        const sut = new Orders()

        // When:
        await sut.place(input)

        // Then:
        await vi.waitFor(() => expect(sink).toHaveBeenCalledTimes(2))
        expect(sink.mock.calls.map(([entry]) => entry)).toEqual([
          entryOf('in', { sku: input.sku }),
          entryOf('out', { order_id: order.id }),
        ])
        expect(sink.mock.calls[0]?.[0].call_id).toBe(sink.mock.calls[1]?.[0].call_id)
      })

      it('should name the method and the class', async () => {
        // Given:
        const sut = new Orders()

        // When:
        await sut.place(input)

        // Then:
        await vi.waitFor(() => expect(sink).toHaveBeenCalledWith(expect.objectContaining({
          kind: 'out',
          method: 'place',
          sender: 'Orders',
        })))
      })

      it('should pick in before the method runs', async () => {
        // Given:
        const sut = new Orders()
        const order_of_calls: string[] = []

        sink.mockImplementation(entry => order_of_calls.push(entry.kind))
        body.mockImplementation(async () => {
          order_of_calls.push('method')

          return order
        })

        // When:
        await sut.placeAwaited(input)

        // Then:
        expect(order_of_calls).toEqual(['in', 'method', 'out'])
      })

      it('should give each call a call_id of its own', async () => {
        // Given:
        const sut = new Orders()

        // When:
        await sut.place(input)
        await sut.place(input)

        // Then:
        await vi.waitFor(() => expect(sink).toHaveBeenCalledTimes(4))

        const ids = new Set(sink.mock.calls.map(([entry]) => entry.call_id))

        expect(ids.size).toBe(2)
      })

    })

    describe('when the method rejects', () => {

      it('should send the error entry and reject with the error as is', async () => {
        // Given:
        const error = new NotFoundFailure()
        const sut = new Orders()

        body.mockRejectedValue(error)

        // When:
        const result = sut.place(input)

        // Then:
        await expect(result).rejects.toBe(error)
        await vi.waitFor(() => expect(sink).toHaveBeenCalledTimes(2))
        expect(sink).toHaveBeenLastCalledWith(entryOf('error', { code: error.code }))
        expect(sink).not.toHaveBeenCalledWith(expect.objectContaining({ kind: 'out' }))
      })

      it('should hand error a RuntimeFailure of an error that is not an issue', async () => {
        // Given:
        const error = new Error(faker.lorem.sentence())
        const picked = vi.fn<(issue: Issue, given: Input) => { code: string }>(() => ({ code: 'x' }))

        class Target {

          @Method.Tap({
            error: picked,
            sink: record,
          })
          async place (next: Input): Promise<Order> {
            return body(next)
          }

        }

        body.mockRejectedValue(error)

        // When:
        await new Target().place(input).catch(() => undefined)

        // Then:
        const [[issue, given]] = picked.mock.calls as [[Issue, Input]]

        expect(issue).toBeInstanceOf(RuntimeFailure)
        expect(issue).toMatchObject({
          cause: error,
          message: error.message,
          method: 'place',
          sender: 'Target',
        })
        expect(given).toBe(input)
      })

    })

    describe('when a pick returns undefined', () => {

      it('should send nothing for it', async () => {
        // Given:
        const sut = new Orders()

        body.mockResolvedValue({
          ...order,
          total: 0,
        })

        // When:
        await sut.placePaid(input)
        await sleep(SETTLE_MS)

        // Then:
        expect(sink).not.toHaveBeenCalled()
      })

    })

    describe('when out takes the arguments too', () => {

      it('should hand it the result, then the arguments', async () => {
        // Given:
        const picked = vi.fn((placed: Order, next: Input, note: string) => ({
          note,
          order_id: placed.id,
          sku: next.sku,
        }))
        const note = faker.lorem.word()

        class Target {

          @Method.Tap({
            out: picked,
            sink: record,
          })
          async place (next: Input, by: string): Promise<Order> {
            return body({
              ...next,
              user_id: by,
            })
          }

        }

        // When:
        await new Target().place(input, note)

        // Then:
        expect(picked).toHaveBeenCalledExactlyOnceWith(order, input, note)
      })

    })

    describe('when Fn.Tap wraps a function', () => {

      it('should send its entries with the function\'s name and an unknown sender', async () => {
        // Given:
        const sut = Fn.Tap({
          out: (placed: Order) => ({ order_id: placed.id }),
          sink: record,
        })(async function placeOrder (next: Input): Promise<Order> {
          return body(next)
        })

        // When:
        const result = await sut(input)

        // Then:
        expect(result).toBe(order)
        await vi.waitFor(() => expect(sink).toHaveBeenCalledExactlyOnceWith({
          call_id: expect.any(String),
          data: { order_id: order.id },
          kind: 'out',
          method: 'placeOrder',
          sender: 'unknown',
        }))
      })

    })

    describe('when entries go to a channel', () => {

      let bus: MemoryBusStore
      let received: Mock
      let channel: BroadcastChannel<Entry>

      class Target {

        @Method.Tap({
          channel: Broadcast.channel<Entry>('orders.journal'),
          out: (placed: Order) => ({ order_id: placed.id }),
        })
        async place (next: Input): Promise<Order> {
          return body(next)
        }

      }

      beforeEach(() => {
        bus = new MemoryBusStore()
        received = vi.fn()
        channel = Broadcast.channel<Entry>('orders.journal')
        TsFoundation.setStore({ bus })
      })

      it('should publish each entry on it', async () => {
        // Given:
        Fn.BroadcastListener({ channel })((message: Entry): unknown => received(message))
        await sleep(SETTLE_MS)

        // When:
        await new Target().place(input)

        // Then:
        await vi.waitFor(() => expect(received).toHaveBeenCalledExactlyOnceWith({
          call_id: expect.any(String),
          data: { order_id: order.id },
          kind: 'out',
          method: 'place',
          sender: 'Target',
        }))
      })

      it('should report data JSON cannot encode as a TypeFailure, the call resolving', async () => {
        // Given:
        class Unencodable {

          @Method.Tap({
            channel,
            out: () => ({ order_id: 1n }) as unknown as { order_id: string },
          })
          async place (next: Input): Promise<Order> {
            return body(next)
          }

        }

        // When:
        const result = await new Unencodable().place(input)

        // Then:
        expect(result).toBe(order)
        await vi.waitFor(() => expect(log).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
          level: 'error',
          name: TypeFailure.name,
        })))
      })

    })

  })

  describe('edge cases', () => {

    describe('with await', () => {

      it('should run the method once the in entry is handed over', async () => {
        // Given:
        const sut = new Orders()
        let release: () => void = () => undefined

        sink.mockImplementation(async entry => {
          if (entry.kind === 'in') await new Promise<void>(resolve => { release = resolve })
        })

        // When:
        const result = sut.placeAwaited(input)

        await sleep(SETTLE_MS)

        // Then:
        expect(body).not.toHaveBeenCalled()
        release()
        await expect(result).resolves.toBe(order)
        expect(body).toHaveBeenCalledOnce()
      })

      it('should settle the call once the out entry is handed over', async () => {
        // Given:
        const sut = new Orders()
        let release: () => void = () => undefined
        let settled = false

        sink.mockImplementation(async entry => {
          if (entry.kind === 'out') await new Promise<void>(resolve => { release = resolve })
        })

        // When:
        const result = sut.placeAwaited(input).then(placed => {
          settled = true

          return placed
        })

        await sleep(SETTLE_MS)

        // Then:
        expect(settled).toBe(false)
        release()
        await expect(result).resolves.toBe(order)
      })

    })

    describe('without await', () => {

      it('should resolve before the sink settles, and dispose should wait for it', async () => {
        // Given:
        const sut = new Orders()
        let release: () => void = () => undefined
        let sent = false

        sink.mockImplementation(async entry => {
          if (entry.kind !== 'out') return

          await new Promise<void>(resolve => { release = resolve })
          sent = true
        })

        // When:
        await sut.place(input)

        let disposed = false
        const disposing = TsFoundation.dispose().then(() => { disposed = true })

        await sleep(SETTLE_MS)

        // Then:
        expect(sent).toBe(false)
        expect(disposed).toBe(false)
        release()
        await disposing
        expect(sent).toBe(true)
      })

      it('should let dispose of another instance return without waiting for this one\'s entries', async () => {
        // Given:
        const sut = new Orders()
        const releases: Array<() => void> = []

        sink.mockImplementation(async () => new Promise<void>(resolve => { releases.push(resolve) }))
        await sut.place(input)

        // When:
        await TsFoundation.dispose(new Orders())

        // Then:
        expect(sink).toHaveBeenCalled()
        releases.forEach(release => release())
      })

      it('should cancel a publish waiting for a bus store on dispose, reporting nothing', async () => {
        // Given:
        class Target {

          @Method.Tap({
            channel: Broadcast.channel<Entry>('orders.journal'),
            out: (placed: Order) => ({ order_id: placed.id }),
          })
          async place (next: Input): Promise<Order> {
            return body(next)
          }

        }

        // When:
        const result = await new Target().place(input)

        await TsFoundation.dispose()

        // Then:
        expect(result).toBe(order)
        expect(log).not.toHaveBeenCalled()
      })

    })

    describe('when the call is canceled', () => {

      it('should send no error entry', async () => {
        // Given:
        const sut = new Orders()

        body.mockRejectedValue(new OperationCanceledIssue())

        // When:
        await sut.place(input).catch(() => undefined)
        await sleep(SETTLE_MS)

        // Then:
        expect(sink).toHaveBeenCalledExactlyOnceWith(entryOf('in', { sku: input.sku }))
      })

    })

  })

  describe('error paths', () => {

    describe('when a pick throws', () => {

      it('should report it, run the method and send the other entries', async () => {
        // Given:
        const sut = new Orders()

        // When:
        const result = await sut.placeFailingPick(input)

        // Then:
        expect(result).toBe(order)
        expect(body).toHaveBeenCalledOnce()
        await vi.waitFor(() => expect(sink).toHaveBeenCalledExactlyOnceWith(entryOf('out', { order_id: order.id })))
        expect(log).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
          level: 'error',
          message: 'Method.Tap: the in entry failed: no sku',
          method: 'placeFailingPick',
          name: RuntimeFailure.name,
          sender: 'Orders',
        }))
      })

    })

    describe('when the sink rejects', () => {

      it('should report it once per entry, the call resolving', async () => {
        // Given:
        const sut = new Orders()

        sink.mockRejectedValue(new Error('down'))

        // When:
        const result = await sut.place(input)

        // Then:
        expect(result).toBe(order)
        await vi.waitFor(() => expect(log).toHaveBeenCalledTimes(2))
        expect(log).toHaveBeenLastCalledWith(expect.objectContaining({
          level: 'error',
          message: 'Method.Tap: the out entry failed: down',
          name: RuntimeFailure.name,
        }))
      })

      it('should report an issue it throws as is', async () => {
        // Given:
        const sut = new Orders()
        const issue = new NotFoundFailure()

        sink.mockImplementation(entry => {
          if (entry.kind === 'out') throw issue
        })

        // When:
        await sut.place(input)

        // Then:
        await vi.waitFor(() => expect(log).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
          code: issue.code,
          name: NotFoundFailure.name,
        })))
      })

      it('should not fail an awaited call', async () => {
        // Given:
        const sut = new Orders()

        sink.mockRejectedValue(new Error('down'))

        // When:
        const result = sut.placeAwaited(input)

        // Then:
        await expect(result).resolves.toBe(order)
        expect(log).toHaveBeenCalledTimes(2)
      })

    })

    describe('when the args are invalid', () => {

      const out = (): object => ({})

      it.each<[string, unknown]>([
        ['no pick', { sink: vi.fn() }],
        ['in not a function', { in: 1, sink: vi.fn() }],
        ['out not a function', { out: 'x', sink: vi.fn() }],
        ['error not a function', { error: {}, sink: vi.fn() }],
        ['neither channel nor sink', { out }],
        ['both channel and sink', { channel: Broadcast.channel('orders'), out, sink: vi.fn() }],
        ['sink not a function', { out, sink: 1 }],
        ['channel not a channel', { channel: 'orders', out }],
        ['await not a boolean', { await: 'yes', out, sink: vi.fn() }],
        ['no args', undefined],
      ])('should throw TypeFailure for %s', (_case, args) => {
        // When:
        const sut = (): unknown => Method.Tap(args as never)

        // Then:
        expect(sut).toThrow(TypeFailure)
      })

    })

  })

})

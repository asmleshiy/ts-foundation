import { faker } from '@faker-js/faker'
import { BusHandler, BusStore, BusUnsubscribe } from '@ts-foundation/core/stores'
import { sleep } from '@ts-foundation/core/utils'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  Mock,
  vi,
} from 'vitest'

import { StoreFactory } from './key'

/**
 * @description How long a message takes at most to reach a subscription, and an idle group claim to be taken
 * over, in the adapter under test.
 */
export type BusContractTiming = {
  deliver_ms: number
  redeliver_ms: number
}

const DEFAULT_TIMING: BusContractTiming = {
  deliver_ms: 100,
  redeliver_ms: 100,
}

type Subscribe = {
  group?: string
  handler: BusHandler
}

/**
 * @description The `BusStore` contract: run it from a spec with a factory for the store under test.
 */
export const describeBusStoreContract = (
  name: string,
  factory: StoreFactory<BusStore>,
  timing: BusContractTiming = DEFAULT_TIMING,
): void => {
  describe(`${ name } (BusStore contract)`, () => {

    let sut: BusStore

    let channel: string
    let messages: string[]
    let first: Mock<BusHandler>
    let second: Mock<BusHandler>
    let stops: BusUnsubscribe[]
    let gate: Promise<void>
    let release: () => void

    const waitFor = { timeout: timing.deliver_ms + timing.redeliver_ms + 2_000 }

    const subscribe = async ({ group, handler }: Subscribe): Promise<BusUnsubscribe> => {
      const stop = await sut.subscribe({
        channel,
        handler,
        ...group === undefined ? {} : { group },
      })

      stops.push(stop)

      return stop
    }

    const publish = async (published: string[] = messages): Promise<void> => {
      for (const message of published) {
        await sut.publish({
          channel,
          message,
        })
      }
    }

    const handled = (handler: Mock<BusHandler>): string[] => handler.mock.calls.map(([message]) => message)

    const settled = (): Promise<void> => sleep(timing.deliver_ms)

    beforeEach(async () => {
      sut = await factory()
      channel = `contract.${ faker.string.alpha(12) }`
      messages = faker.helpers.multiple(() => faker.string.alpha(10), { count: 3 })
      first = vi.fn<BusHandler>()
      second = vi.fn<BusHandler>()
      stops = []
      gate = new Promise(resolve => { release = resolve })
    })

    afterEach(async () => {
      release()
      await Promise.all(stops.map(stop => stop()))
    })

    describe('without a group', () => {

      it('should deliver the messages in publish order', async () => {
        // Given:
        await subscribe({ handler: first })

        // When:
        await publish()

        // Then:
        await vi.waitFor(() => expect(handled(first)).toEqual(messages), waitFor)
      })

      it('should deliver each message to every subscription', async () => {
        // Given:
        await subscribe({ handler: first })
        await subscribe({ handler: second })

        // When:
        await publish()

        // Then:
        await vi.waitFor(() => expect(handled(second)).toEqual(messages), waitFor)
        await vi.waitFor(() => expect(handled(first)).toEqual(messages), waitFor)
      })

      it('should hand a subscription one message at a time', async () => {
        // Given:
        first.mockImplementation(() => gate)

        await subscribe({ handler: first })

        // When:
        await publish()
        await settled()

        // Then:
        expect(first).toHaveBeenCalledOnce()
      })

      it('should go on after a handler rejects', async () => {
        // Given:
        first.mockRejectedValueOnce(new Error(faker.lorem.sentence()))

        await subscribe({ handler: first })

        // When:
        await publish()

        // Then:
        await vi.waitFor(() => expect(handled(first)).toEqual(messages), waitFor)
      })

      it('should NOT deliver a message published before subscribing', async () => {
        // Given:
        await publish()
        await subscribe({ handler: first })

        // When:
        await settled()

        // Then:
        expect(first).not.toHaveBeenCalled()
      })

      it('should NOT deliver after the subscription stopped', async () => {
        // Given:
        const stop = await subscribe({ handler: first })

        await stop()

        // When:
        await publish()
        await settled()

        // Then:
        expect(first).not.toHaveBeenCalled()
      })

      it('should NOT hand on the messages waiting when the subscription stopped', async () => {
        // Given:
        first.mockImplementation(() => gate)

        const stop = await subscribe({ handler: first })

        await publish()
        await vi.waitFor(() => expect(first).toHaveBeenCalledOnce(), waitFor)

        // When:
        await stop()
        release()
        await settled()

        // Then:
        expect(first).toHaveBeenCalledOnce()
      })

      it('should NOT deliver the messages of another channel', async () => {
        // Given:
        await subscribe({ handler: first })

        // When:
        await sut.publish({
          channel: `contract.${ faker.string.alpha(12) }`,
          message: faker.string.alpha(10),
        })
        await settled()

        // Then:
        expect(first).not.toHaveBeenCalled()
      })

    })

    describe('with a group', () => {

      let group: string

      beforeEach(() => {
        group = faker.string.alpha(10)
      })

      it('should deliver each message to one subscription of the group', async () => {
        // Given:
        await subscribe({
          group,
          handler: first,
        })
        await subscribe({
          group,
          handler: second,
        })

        // When:
        await publish()

        // Then:
        await vi.waitFor(() => expect([...handled(first), ...handled(second)].sort()).toEqual([...messages].sort()), waitFor)
        await settled()
        expect(first.mock.calls.length + second.mock.calls.length).toBe(messages.length)
      })

      it('should hand a subscription of the group one message at a time', async () => {
        // Given:
        first.mockImplementation(() => gate)

        await subscribe({
          group,
          handler: first,
        })

        // When:
        await publish()
        await settled()

        // Then:
        expect(first).toHaveBeenCalledOnce()
      })

      it('should deliver each message to every group', async () => {
        // Given:
        await subscribe({
          group,
          handler: first,
        })
        await subscribe({
          group: faker.string.alpha(11),
          handler: second,
        })

        // When:
        await publish()

        // Then:
        await vi.waitFor(() => expect(handled(second)).toEqual(messages), waitFor)
        await vi.waitFor(() => expect(handled(first)).toEqual(messages), waitFor)
      })

      it('should deliver each message to a group and to a subscription without one', async () => {
        // Given:
        await subscribe({
          group,
          handler: first,
        })
        await subscribe({ handler: second })

        // When:
        await publish()

        // Then:
        await vi.waitFor(() => expect(handled(second)).toEqual(messages), waitFor)
        await vi.waitFor(() => expect(handled(first)).toEqual(messages), waitFor)
      })

      it('should keep the messages published while no subscription of the group runs', async () => {
        // Given:
        const stop = await subscribe({
          group,
          handler: first,
        })

        await stop()
        await publish()

        // When:
        await subscribe({
          group,
          handler: second,
        })

        // Then:
        await vi.waitFor(() => expect(handled(second)).toEqual(messages), waitFor)
      })

      it('should NOT deliver a message published before the group existed', async () => {
        // Given:
        await publish()
        await subscribe({
          group,
          handler: first,
        })

        // When:
        await settled()

        // Then:
        expect(first).not.toHaveBeenCalled()
      })

      it('should hand the message of a stopped subscription to another one of the group', async () => {
        // Given:
        const [message] = messages as [string]

        first.mockImplementation(() => gate)

        const stop = await subscribe({
          group,
          handler: first,
        })

        await publish([message])
        await vi.waitFor(() => expect(first).toHaveBeenCalledOnce(), waitFor)

        // When:
        await stop()
        await subscribe({
          group,
          handler: second,
        })

        // Then:
        await vi.waitFor(() => expect(handled(second)).toEqual([message]), waitFor)
      })

      it('should NOT deliver again a message whose handler rejected', async () => {
        // Given:
        const [message] = messages as [string]

        first.mockRejectedValue(new Error(faker.lorem.sentence()))

        await subscribe({
          group,
          handler: first,
        })
        await subscribe({
          group,
          handler: second,
        })

        // When:
        await publish([message])
        await vi.waitFor(() => expect(first.mock.calls.length + second.mock.calls.length).toBe(1), waitFor)
        await sleep(timing.deliver_ms + timing.redeliver_ms)

        // Then:
        expect(first.mock.calls.length + second.mock.calls.length).toBe(1)
      })

    })

  })
}

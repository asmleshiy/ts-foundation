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

import { BusHandler, MemoryBusStore } from '..'
import { sleep } from '../../utils'

describe(MemoryBusStore.name, () => {

  let sut: MemoryBusStore

  let channel: string
  let group: string
  let messages: string[]
  let first: Mock<BusHandler>
  let second: Mock<BusHandler>

  beforeEach(() => {
    sut = new MemoryBusStore()
    channel = faker.string.alpha(10)
    group = faker.string.alpha(10)
    messages = faker.helpers.multiple(() => faker.string.alpha(10), { count: 4 })
    first = vi.fn<BusHandler>()
    second = vi.fn<BusHandler>()
  })

  afterEach(() => {
    vi.resetAllMocks()
  })

  describe('when a group has two idle subscriptions', () => {

    it('should hand them its messages in turn', async () => {
      // Given:
      const [message, next] = messages as [string, string]

      await sut.subscribe({
        channel,
        group,
        handler: first,
      })
      await sut.subscribe({
        channel,
        group,
        handler: second,
      })
      await sut.publish({
        channel,
        message,
      })
      await vi.waitFor(() => expect(first).toHaveBeenCalledOnce())
      await sleep(0)

      // When:
      await sut.publish({
        channel,
        message: next,
      })

      // Then:
      await vi.waitFor(() => expect(second).toHaveBeenCalledExactlyOnceWith(next))
      expect(first).toHaveBeenCalledOnce()
    })

  })

  describe('when a channel has no subscription', () => {

    it('should drop the message', async () => {
      // Given:
      await sut.publish({
        channel,
        message: faker.string.alpha(10),
      })

      // When:
      await sut.subscribe({
        channel,
        handler: first,
      })
      await sut.publish({
        channel,
        message: faker.string.alpha(10),
      })

      // Then:
      await vi.waitFor(() => expect(first).toHaveBeenCalledOnce())
    })

  })

  describe('when a handler throws synchronously', () => {

    it('should go on with the next message', async () => {
      // Given:
      first.mockImplementationOnce(() => {
        throw new Error(faker.lorem.sentence())
      })

      await sut.subscribe({
        channel,
        handler: first,
      })

      // When:
      await Promise.all(messages.map(message => sut.publish({
        channel,
        message,
      })))

      // Then:
      await vi.waitFor(() => expect(first).toHaveBeenCalledTimes(messages.length))
    })

  })

  describe('when a subscription is stopped twice', () => {

    it('should keep the other subscriptions of the group', async () => {
      // Given:
      const [message] = messages as [string]
      const stop = await sut.subscribe({
        channel,
        group,
        handler: second,
      })

      await sut.subscribe({
        channel,
        group,
        handler: first,
      })

      // When:
      await stop()
      await stop()
      await sut.publish({
        channel,
        message,
      })

      // Then:
      await vi.waitFor(() => expect(first).toHaveBeenCalledExactlyOnceWith(message))
    })

  })

  describe('when a stopped subscription hands over its message', () => {

    it('should hand it on before the later ones', async () => {
      // Given:
      const stop = await sut.subscribe({
        channel,
        group,
        handler: () => new Promise(() => undefined),
      })

      await Promise.all(messages.map(message => sut.publish({
        channel,
        message,
      })))

      // When:
      await stop()
      await sut.subscribe({
        channel,
        group,
        handler: first,
      })

      // Then:
      await vi.waitFor(() => expect(first.mock.calls.map(([message]) => message)).toEqual(messages))
    })

  })

})

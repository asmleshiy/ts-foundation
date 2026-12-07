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
} from '..'
import {
  IssueCode,
  OperationCanceledIssue,
  RuntimeFailure,
} from '../../exceptions'
import { TsFoundation } from '../../lifecycle'
import { MemoryBusStore } from '../../stores'
import { sleep } from '../../utils'

import {
  carrierOf,
  idsOf,
  RecordingTelemetry,
  recordingTelemetry,
} from './telemetry'

const SETTLE_MS = 20

describe('Method.Broadcast and Method.BroadcastListener with a telemetry hook', () => {

  let bus: MemoryBusStore
  let publish: Mock
  let received: Mock
  let recording: RecordingTelemetry
  let channel: BroadcastChannel<string>
  let value: string

  const listen = (): void => {
    Fn.BroadcastListener({ channel })(async function welcome (message: string): Promise<void> {
      await received(message, recording.telemetry.ids())
    })
  }

  const listenerEvents = (): unknown[] => recording.events
    .filter(({ decorator }) => decorator === 'Method.BroadcastListener')

  const listenerEvent = (name: 'broadcast.handled' | 'broadcast.received', result?: 'error' | 'ok'): object => ({
    channel: channel.name,
    decorator: 'Method.BroadcastListener',
    function: 'welcome',
    name,
    ...result === undefined ? {} : { result },
    scope: 'global',
  })

  const publisher = (): () => Promise<string> => Fn.Broadcast({ channel })(async function create (): Promise<string> {
    return value
  })

  const sentEnvelope = (): unknown => JSON.parse(publish.mock.calls[0]?.[0].message)

  beforeEach(() => {
    bus = new MemoryBusStore()
    received = vi.fn()
    recording = recordingTelemetry()
    channel = Broadcast.channel<string>(`events.${ faker.string.alpha(10) }`)
    value = faker.string.alpha(10)
    publish = vi.fn(bus.publish.bind(bus))
    vi.spyOn(bus, 'publish').mockImplementation(publish)
    TsFoundation
      .setLogger({ logger: null })
      .setStore({ bus })
      .setTelemetry({ telemetry: recording.telemetry })
  })

  afterEach(async () => {
    await TsFoundation.dispose()
    TsFoundation.reset()
    vi.restoreAllMocks()
    vi.resetAllMocks()
  })

  describe('happy path', () => {

    describe('when a message is published under a span', () => {

      it('should carry the span\'s trace context in the envelope', async () => {
        // Given:
        const sut = Fn.Trace()(publisher())

        // When:
        await sut()

        // Then:
        expect(sentEnvelope()).toEqual(expect.objectContaining({
          data: value,
          trace_context: carrierOf(idsOf('create')),
        }))
      })

    })

    describe('when a listener gets a message', () => {

      it('should handle it in a consumer span continuing the publisher\'s trace', async () => {
        // Given:
        listen()

        await sleep(SETTLE_MS)

        const sut = Fn.Trace()(publisher())

        // When:
        await sut()

        // Then:
        await vi.waitFor(() => expect(received).toHaveBeenCalledExactlyOnceWith(value, idsOf(`process ${ channel.name }`)))
        expect(recording.spans).toContainEqual({
          attributes: {},
          function: 'welcome',
          message: {
            carrier: carrierOf(idsOf('create')),
            channel: channel.name,
          },
          name: `process ${ channel.name }`,
          scope: 'global',
        })
      })

      it('should record broadcast.received, then broadcast.handled with ok', async () => {
        // Given:
        listen()

        await sleep(SETTLE_MS)

        // When:
        await publisher()()

        // Then:
        await vi.waitFor(() => expect(listenerEvents()).toEqual([
          listenerEvent('broadcast.received'),
          listenerEvent('broadcast.handled', 'ok'),
        ]))
      })

    })

    describe('when a listener rejects', () => {

      it('should record broadcast.handled with error, end the span with it and count the report', async () => {
        // Given:
        const error = new Error(faker.lorem.sentence())

        received.mockRejectedValueOnce(error)
        listen()

        await sleep(SETTLE_MS)

        // When:
        await publisher()()

        // Then:
        await vi.waitFor(() => expect(listenerEvents()).toEqual([
          listenerEvent('broadcast.received'),
          listenerEvent('broadcast.handled', 'error'),
          {
            code: IssueCode.Runtime,
            decorator: 'Method.BroadcastListener',
            error: RuntimeFailure.name,
            function: 'welcome',
            level: 'error',
            name: 'issue.reported',
            scope: 'global',
          },
        ]))
        expect(recording.outcomes).toContainEqual({
          error,
          status: 'error',
        })
      })

      it('should NOT record broadcast.handled for a canceled issue', async () => {
        // Given:
        received.mockRejectedValueOnce(new OperationCanceledIssue())
        listen()

        await sleep(SETTLE_MS)

        // When:
        await publisher()()

        // Then:
        await vi.waitFor(() => expect(received).toHaveBeenCalledOnce())
        await sleep(SETTLE_MS)
        expect(listenerEvents()).toEqual([listenerEvent('broadcast.received')])
      })

    })

  })

  describe('edge cases', () => {

    describe('when no span is active', () => {

      it('should send the envelope without a trace context', async () => {
        // Given:
        const sut = publisher()

        // When:
        await sut()

        // Then:
        expect(sentEnvelope()).not.toHaveProperty('trace_context')
      })

    })

    describe('when no hook is set', () => {

      it('should handle a message without a span', async () => {
        // Given:
        TsFoundation.setTelemetry({ telemetry: undefined })
        listen()

        await sleep(SETTLE_MS)

        // When:
        await publisher()()

        // Then:
        await vi.waitFor(() => expect(received).toHaveBeenCalledExactlyOnceWith(value, undefined))
        expect(recording.spans).toEqual([])
      })

    })

    describe('when the envelope\'s trace context is malformed', () => {

      it.each<[string, unknown, unknown]>([
        ['text fields among others', {
          count: 1,
          traceparent: 'parent',
        }, { traceparent: 'parent' }],
        ['no text field', { count: 1 }, undefined],
        ['a string', 'parent', undefined],
        ['an array', ['parent'], undefined],
      ])('should continue only from its text fields for %s', async (_case, traceContext, carrier) => {
        // Given:
        listen()

        await sleep(SETTLE_MS)

        // When:
        await bus.publish({
          channel: channel.name,
          message: JSON.stringify({
            channel: channel.name,
            data: value,
            sent_at: new Date().toISOString(),
            trace_context: traceContext,
          }),
        })

        // Then:
        await vi.waitFor(() => expect(received).toHaveBeenCalledOnce())
        expect(recording.spans).toEqual([expect.objectContaining({
          message: {
            carrier,
            channel: channel.name,
          },
        })])
      })

    })

  })

  describe('error paths', () => {

    describe('when injecting the trace context fails', () => {

      it('should publish the envelope without it', async () => {
        // Given:
        vi.spyOn(recording.telemetry, 'inject').mockImplementation(() => {
          throw new Error(faker.lorem.word())
        })

        const sut = Fn.Trace()(publisher())

        // When:
        const result = await sut()

        // Then:
        expect(result).toBe(value)
        expect(sentEnvelope()).not.toHaveProperty('trace_context')
      })

    })

  })

})

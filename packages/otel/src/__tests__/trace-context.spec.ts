import { faker } from '@faker-js/faker'
import { context, SpanKind } from '@opentelemetry/api'
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks'
import {
  Broadcast,
  BroadcastChannel,
  Fn,
} from '@ts-foundation/core/decorators'
import { Telemetry, TsFoundation } from '@ts-foundation/core/lifecycle'
import { MemoryBusStore } from '@ts-foundation/core/stores'
import { sleep } from '@ts-foundation/core/utils'
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  Mock,
  vi,
} from 'vitest'

import { otelTelemetry } from '..'

import { Harness, harnessOf } from './harness'

const SETTLE_MS = 20

describe('the trace context across Broadcast and root spans', () => {

  let sut: Telemetry

  let harness: Harness
  let received: Mock
  let channel: BroadcastChannel<string>
  let value: string

  const listen = (): void => {
    Fn.BroadcastListener({ channel })(function welcome (message: string): void {
      received(message)
    })
  }

  const publisher = (): () => Promise<string> => Fn.Trace()(Fn.Broadcast({ channel })(async function create (): Promise<string> {
    return value
  }))

  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable())
  })

  afterAll(() => {
    context.disable()
  })

  beforeEach(() => {
    harness = harnessOf()
    sut = harness.telemetry
    received = vi.fn()
    channel = Broadcast.channel<string>(`events.${ faker.string.alpha(10) }`)
    value = faker.string.alpha(10)
    TsFoundation
      .setLogger({ logger: null })
      .setStore({ bus: new MemoryBusStore() })
      .setTelemetry({ telemetry: sut })
  })

  afterEach(async () => {
    await TsFoundation.dispose()
    TsFoundation.reset()
    await harness.shutdown()
    vi.resetAllMocks()
  })

  describe('happy path', () => {

    describe('when a span is active', () => {

      it('should inject its W3C traceparent', () => {
        // When:
        const result = harness.tracer.startActiveSpan('outer', span => {
          const carrier = sut.inject()

          span.end()

          return carrier
        })

        // Then:
        const spanContext = harness.spans()[0]?.spanContext()

        expect(result).toEqual({ traceparent: `00-${ spanContext?.traceId }-${ spanContext?.spanId }-01` })
      })

    })

    describe('when a listener gets a message published under a span', () => {

      it('should handle it in a consumer span, a child of the publisher\'s', async () => {
        // Given:
        listen()

        await sleep(SETTLE_MS)

        // When:
        await publisher()()

        // Then:
        await vi.waitFor(() => expect(harness.spans()).toHaveLength(2))

        // The listener may settle before the publisher's span ends: tell them apart by kind, not by order.
        const consumer = harness.spans().find(span => span.kind === SpanKind.CONSUMER)
        const create = harness.spans().find(span => span !== consumer)

        expect(consumer).toEqual(expect.objectContaining({
          attributes: {
            'code.function.name': 'welcome',
            'messaging.destination.name': channel.name,
            'messaging.operation.type': 'process',
            'ts_foundation.scope': 'global',
          },
          kind: SpanKind.CONSUMER,
          name: `process ${ channel.name }`,
        }))
        expect(consumer?.parentSpanContext?.spanId).toBe(create?.spanContext().spanId)
        expect(consumer?.spanContext().traceId).toBe(create?.spanContext().traceId)
        expect(received).toHaveBeenCalledExactlyOnceWith(value)
      })

    })

  })

  describe('edge cases', () => {

    describe('when no span is active', () => {

      it('should inject nothing', () => {
        expect(sut.inject()).toBeUndefined()
      })

      it('should start the consumer span a trace of its own', async () => {
        // Given:
        listen()

        await sleep(SETTLE_MS)

        // When:
        await Fn.Broadcast({ channel })(async (): Promise<string> => value)()

        // Then:
        await vi.waitFor(() => expect(harness.spans()).toHaveLength(1))
        expect(harness.spans()[0]?.parentSpanContext).toBeUndefined()
      })

    })

    describe('when the message comes from another process', () => {

      it('should continue the trace its carrier names', () => {
        // Given:
        const traceId = faker.string.hexadecimal({
          casing: 'lower',
          length: 32,
          prefix: '',
        })
        const spanId = faker.string.hexadecimal({
          casing: 'lower',
          length: 16,
          prefix: '',
        })

        // When:
        sut.span({
          attributes: {},
          function: 'welcome',
          message: {
            carrier: { traceparent: `00-${ traceId }-${ spanId }-01` },
            channel: channel.name,
          },
          name: `process ${ channel.name }`,
          scope: 'global',
        }, span => span.end({ status: 'ok' }))

        // Then:
        const [consumer] = harness.spans()

        expect(consumer?.parentSpanContext?.spanId).toBe(spanId)
        expect(consumer?.spanContext().traceId).toBe(traceId)
      })

    })

    describe('when a root span opens under an active one', () => {

      it('should start a trace of its own, as an Interval run does', () => {
        // When:
        harness.tracer.startActiveSpan('request', request => {
          sut.span({
            attributes: {},
            function: 'poll',
            name: 'interval poll',
            root: true,
            scope: 'global',
          }, span => span.end({ status: 'ok' }))
          request.end()
        })

        // Then:
        const [run, request] = harness.spans()

        expect(run?.name).toBe('interval poll')
        expect(run?.parentSpanContext).toBeUndefined()
        expect(run?.spanContext().traceId).not.toBe(request?.spanContext().traceId)
      })

    })

    describe('when no propagator is given', () => {

      it('should inject through the global API, a no-op without an SDK', () => {
        // Given:
        const global = otelTelemetry({ tracer: harness.tracer })

        // When:
        const result = harness.tracer.startActiveSpan('outer', span => {
          const carrier = global.inject()

          span.end()

          return carrier
        })

        // Then:
        expect(result).toBeUndefined()
      })

    })

  })

})

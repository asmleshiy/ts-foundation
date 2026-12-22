import { faker } from '@faker-js/faker'
import {
  context,
  diag,
  DiagLogLevel,
  SpanStatusCode,
  trace,
} from '@opentelemetry/api'
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks'
import { Fn, Method } from '@ts-foundation/core/decorators'
import { OperationCanceledIssue } from '@ts-foundation/core/exceptions'
import {
  Telemetry,
  TelemetryEvent,
  TsFoundation,
} from '@ts-foundation/core/lifecycle'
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

type Origin = Pick<TelemetryEvent, 'decorator' | 'function' | 'scope'>

const SECONDS = [0.005, 0.01, 0.025, 0.05, 0.075, 0.1, 0.25, 0.5, 0.75, 1, 2.5, 5, 7.5, 10, 30, 60] as const
const ENTRIES = [1, 2, 5, 10, 25, 50, 100, 250, 500, 1_000] as const

describe(otelTelemetry.name, () => {

  let sut: Telemetry

  let harness: Harness
  let body: Mock
  let log: Mock
  let id: string
  let value: string
  let origin: Origin

  const inSpan = (run: () => void): void => {
    sut.span({
      attributes: {},
      function: origin.function,
      name: origin.function,
      scope: origin.scope,
    }, span => {
      run()
      span.end({ status: 'ok' })
    })
  }

  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable())
  })

  afterAll(() => {
    context.disable()
  })

  beforeEach(() => {
    harness = harnessOf()
    sut = harness.telemetry
    body = vi.fn()
    log = vi.fn()
    id = faker.string.uuid()
    value = faker.string.alpha(10)
    origin = {
      decorator: faker.helpers.arrayElement(['Method.Retry', 'Method.Bulk']),
      function: `${ faker.word.noun() }.${ faker.word.verb() }`,
      scope: faker.string.alpha(8),
    }
    body.mockResolvedValue(value)
    TsFoundation
      .setLogger({ logger: { log } })
      .setTelemetry({ telemetry: sut })
  })

  afterEach(async () => {
    await TsFoundation.dispose()
    TsFoundation.reset()
    await harness.shutdown()
    vi.resetAllMocks()
  })

  describe('happy path', () => {

    describe('when a traced method is called', () => {

      it('should end a span named after the class and method, with its attributes', async () => {
        // Given:
        class Billing {

          @Method.Trace({ attributes: (key: string) => ({ 'invoice.id': key }) })
          async charge (key: string): Promise<string> {
            return body(key)
          }

        }

        // When:
        const result = await new Billing().charge(id)

        // Then:
        expect(result).toBe(value)
        expect(harness.spans()).toEqual([expect.objectContaining({
          attributes: {
            'code.function.name': 'Billing.charge',
            'invoice.id': id,
            'ts_foundation.scope': 'global',
          },
          name: 'Billing.charge',
          status: { code: SpanStatusCode.UNSET },
        })])
      })

      it('should make a span opened inside it its child', async () => {
        // Given:
        const inner = Fn.Trace()(async function inner (key: string): Promise<string> {
          return body(key)
        })
        const outer = Fn.Trace()(async function outer (key: string): Promise<string> {
          return inner(key)
        })

        // When:
        await outer(id)

        // Then:
        const [child, parent] = harness.spans()

        expect(child?.parentSpanContext?.spanId).toBe(parent?.spanContext().spanId)
        expect(child?.spanContext().traceId).toBe(parent?.spanContext().traceId)
      })

    })

    describe('when a decorator records an event under a traced method', () => {

      it('should add it to the span and count it', async () => {
        // Given:
        const error = new TypeError(faker.lorem.sentence())

        body.mockRejectedValueOnce(error)

        const sut = Fn.Trace()(Fn.Retry({
          count: 1,
          delay_ms: 0,
        })(async function load (key: string): Promise<string> {
          return body(key)
        }))

        // When:
        await sut(id)

        // Then:
        const attributes = {
          'code.function.name': 'load',
          'error.type': 'TypeError',
          'ts_foundation.decorator': 'Method.Retry',
          'ts_foundation.scope': 'global',
        }

        expect(harness.spans()[0]?.events).toEqual([expect.objectContaining({
          attributes: {
            ...attributes,
            'ts_foundation.retry.attempt': 2,
          },
          name: 'retry',
        })])
        await expect(harness.measured('ts_foundation.retry.attempts')).resolves.toEqual([{
          attributes,
          value: 1,
        }])
      })

    })

    describe('when TryCatch logs under a traced method', () => {

      it('should log the ids of the span and record the exception and the report on it', async () => {
        // Given:
        body.mockRejectedValue(new Error(faker.lorem.sentence()))

        const sut = Fn.Trace()(Fn.TryCatch({
          logging: true,
          resolve: () => undefined,
        })(async function load (key: string): Promise<string | undefined> {
          return body(key)
        }))

        // When:
        await sut(id)

        // Then:
        const spanContext = harness.spans()[0]?.spanContext()

        expect(log).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
          span_id: spanContext?.spanId,
          trace_id: spanContext?.traceId,
        }))
        expect(harness.spans()[0]?.events).toEqual([
          expect.objectContaining({ name: 'exception' }),
          expect.objectContaining({ name: 'issue.reported' }),
        ])
      })

    })

    describe('when an event is recorded', () => {

      it.each<[string, TelemetryEvent['name'], object, string, object, number]>([
        ['admitted', 'admitted', { wait_ms: 500 }, 'ts_foundation.concurrency.wait.duration', {}, 0.5],
        ['broadcast.published', 'broadcast.published', { channel: 'users' }, 'ts_foundation.broadcast.published', { 'messaging.destination.name': 'users' }, 1],
        ['broadcast.received', 'broadcast.received', { channel: 'users' }, 'ts_foundation.broadcast.received', { 'messaging.destination.name': 'users' }, 1],
        ['broadcast.handled', 'broadcast.handled', {
          channel: 'users',
          result: 'error',
        }, 'ts_foundation.broadcast.handled', {
          'messaging.destination.name': 'users',
          'ts_foundation.broadcast.result': 'error',
        }, 1],
        ['bulk.sent size', 'bulk.sent', {
          duration_ms: 200,
          size: 3,
        }, 'ts_foundation.bulk.batch.size', {}, 3],
        ['bulk.sent duration', 'bulk.sent', {
          duration_ms: 200,
          size: 3,
        }, 'ts_foundation.bulk.send.duration', {}, 0.2],
        ['a failed bulk.sent', 'bulk.sent', {
          duration_ms: 200,
          error: new RangeError(),
          size: 3,
        }, 'ts_foundation.bulk.batch.size', { 'error.type': 'RangeError' }, 3],
        ['cache', 'cache', { result: 'hit' }, 'ts_foundation.cache.requests', { 'ts_foundation.cache.result': 'hit' }, 1],
        ['cron.run', 'cron.run', {
          at: '0 * * * *',
          result: 'error',
        }, 'ts_foundation.cron.runs', {
          'ts_foundation.cron.result': 'error',
        }, 1],
        ['a caught-up cron.run', 'cron.run', {
          at: '0 * * * *',
          caught_up: true,
          result: 'ok',
        }, 'ts_foundation.cron.runs', {
          'ts_foundation.cron.caught_up': true,
          'ts_foundation.cron.result': 'ok',
        }, 1],
        ['a missed cron.run', 'cron.run', {
          at: '0 3 * * *',
          result: 'missed',
        }, 'ts_foundation.cron.runs', {
          'ts_foundation.cron.result': 'missed',
        }, 1],
        ['deduped', 'deduped', { size: 3 }, 'ts_foundation.dedupe.skipped', {}, 3],
        ['filtered', 'filtered', {}, 'ts_foundation.filter.skipped', {}, 1],
        ['issue.reported', 'issue.reported', {
          code: '2.7',
          error: 'RuntimeFailure',
          level: 'error',
        }, 'ts_foundation.issues.reported', {
          'error.type': 'RuntimeFailure',
          'ts_foundation.issue.code': '2.7',
          'ts_foundation.log.level': 'error',
        }, 1],
        ['interval.run', 'interval.run', { result: 'skipped' }, 'ts_foundation.interval.runs', { 'ts_foundation.interval.result': 'skipped' }, 1],
        ['locked', 'locked', { wait_ms: 250 }, 'ts_foundation.lock.wait.duration', {}, 0.25],
        ['retry', 'retry', {
          attempt: 2,
          error: 'refused',
        }, 'ts_foundation.retry.attempts', { 'error.type': '_OTHER' }, 1],
        ['skipped', 'skipped', {}, 'ts_foundation.lock.skipped', {}, 1],
        ['split', 'split', {
          error: new RangeError(),
          reason: 'halved',
          size: 4,
        }, 'ts_foundation.split.resends', {
          'error.type': 'RangeError',
          'ts_foundation.split.reason': 'halved',
        }, 1],
        ['split.rejected', 'split.rejected', {
          error: new RangeError(),
          reason: 'max_calls',
          size: 3,
        }, 'ts_foundation.split.rejected', {
          'error.type': 'RangeError',
          'ts_foundation.split.reason': 'max_calls',
        }, 3],
        ['throttled', 'throttled', { wait_ms: 1_500 }, 'ts_foundation.throttle.wait.duration', {}, 1.5],
        ['timeout', 'timeout', { timeout_ms: 100 }, 'ts_foundation.timeouts', {}, 1],
      ])('should measure %s', async (_case, name, fields, metric, attributes, measured) => {
        // When:
        sut.event({
          ...origin,
          ...fields,
          name,
        } as TelemetryEvent)

        // Then:
        await expect(harness.measured(metric)).resolves.toEqual([{
          attributes: {
            'code.function.name': origin.function,
            'ts_foundation.decorator': origin.decorator,
            'ts_foundation.scope': origin.scope,
            ...attributes,
          },
          value: measured,
        }])
      })

      it.each<[string, TelemetryEvent['name'], object, string, readonly number[]]>([
        ['admitted', 'admitted', { wait_ms: 500 }, 'ts_foundation.concurrency.wait.duration', SECONDS],
        ['bulk.sent duration', 'bulk.sent', {
          duration_ms: 200,
          size: 3,
        }, 'ts_foundation.bulk.send.duration', SECONDS],
        ['bulk.sent size', 'bulk.sent', {
          duration_ms: 200,
          size: 3,
        }, 'ts_foundation.bulk.batch.size', ENTRIES],
        ['locked', 'locked', { wait_ms: 250 }, 'ts_foundation.lock.wait.duration', SECONDS],
        ['throttled', 'throttled', { wait_ms: 1_500 }, 'ts_foundation.throttle.wait.duration', SECONDS],
      ])('should bucket %s on boundaries sized for its unit', async (_case, name, fields, metric, boundaries) => {
        // When:
        sut.event({
          ...origin,
          ...fields,
          name,
        } as TelemetryEvent)

        // Then:
        await expect(harness.boundaries(metric)).resolves.toEqual(boundaries)
      })

      it.each<[TelemetryEvent['name'], object, object]>([
        ['admitted', { wait_ms: 500 }, { 'ts_foundation.wait.duration': 0.5 }],
        ['bulk.sent', {
          duration_ms: 200,
          size: 3,
        }, {
          'ts_foundation.bulk.duration': 0.2,
          'ts_foundation.bulk.size': 3,
        }],
        ['cron.run', {
          at: '0 3 * * *',
          result: 'ok',
        }, {
          'ts_foundation.cron.at': '0 3 * * *',
          'ts_foundation.cron.result': 'ok',
        }],
        ['deduped', { size: 3 }, { 'ts_foundation.dedupe.size': 3 }],
        ['locked', { wait_ms: 250 }, { 'ts_foundation.wait.duration': 0.25 }],
        ['retry', {
          attempt: 2,
          error: new TypeError(),
        }, {
          'error.type': 'TypeError',
          'ts_foundation.retry.attempt': 2,
        }],
        ['split', {
          error: new TypeError(),
          reason: 'retried',
          size: 2,
        }, {
          'error.type': 'TypeError',
          'ts_foundation.split.reason': 'retried',
          'ts_foundation.split.size': 2,
        }],
        ['split.rejected', {
          error: new TypeError(),
          reason: 'failed',
          size: 1,
        }, {
          'error.type': 'TypeError',
          'ts_foundation.split.reason': 'failed',
          'ts_foundation.split.size': 1,
        }],
        ['throttled', { wait_ms: 1_500 }, { 'ts_foundation.wait.duration': 1.5 }],
        ['timeout', { timeout_ms: 100 }, { 'ts_foundation.timeout': 0.1 }],
      ])('should add %s to the active span with its details', (name, fields, details) => {
        // When:
        inSpan(() => sut.event({
          ...origin,
          ...fields,
          name,
        } as TelemetryEvent))

        // Then:
        expect(harness.spans()[0]?.events).toEqual([expect.objectContaining({
          attributes: {
            'code.function.name': origin.function,
            'ts_foundation.decorator': origin.decorator,
            'ts_foundation.scope': origin.scope,
            ...details,
          },
          name,
        })])
      })

    })

    describe('when a span is active', () => {

      it('should return its ids', () => {
        // When:
        const result = sut.span({
          attributes: {},
          function: origin.function,
          name: origin.function,
          scope: origin.scope,
        }, span => {
          const ids = sut.ids()

          span.end({ status: 'ok' })

          return ids
        })

        // Then:
        const spanContext = harness.spans()[0]?.spanContext()

        expect(result).toEqual({
          span_id: spanContext?.spanId,
          trace_id: spanContext?.traceId,
        })
      })

    })

  })

  describe('edge cases', () => {

    describe('when no span is active', () => {

      it('should return no ids', () => {
        expect(sut.ids()).toBeUndefined()
      })

      it('should still measure an event', async () => {
        // When:
        sut.event({
          ...origin,
          name: 'skipped',
        })

        // Then:
        await expect(harness.measured('ts_foundation.lock.skipped')).resolves.toEqual([expect.objectContaining({ value: 1 })])
        expect(harness.spans()).toEqual([])
      })

      it('should drop an exception', () => {
        // When:
        const call = (): void => sut.event({
          ...origin,
          error: new Error(faker.lorem.sentence()),
          name: 'exception',
        })

        // Then:
        expect(call).not.toThrow()
      })

    })

    describe('when the active span context is invalid', () => {

      it('should return no ids for an invalid span context', () => {
        // When:
        const result = context.with(trace.setSpan(context.active(), trace.wrapSpanContext({
          spanId: '0000000000000000',
          traceFlags: 0,
          traceId: '00000000000000000000000000000000',
        })), () => sut.ids())

        // Then:
        expect(result).toBeUndefined()
      })

    })

    describe('when the active span has ended', () => {

      const inEnded = (run: () => void): void => {
        const span = harness.tracer.startSpan(origin.function)

        span.end()
        context.with(trace.setSpan(context.active(), span), run)
      }

      it('should add no event to it and still measure the event', async () => {
        // When:
        inEnded(() => sut.event({
          ...origin,
          name: 'skipped',
        }))

        // Then:
        expect(harness.spans().map(({ events }) => events)).toEqual([[]])
        await expect(harness.measured('ts_foundation.lock.skipped')).resolves.toEqual([expect.objectContaining({ value: 1 })])
      })

      it('should not make the SDK warn of an ended span', () => {
        // Given:
        const warn = vi.fn()

        diag.setLogger({
          debug: vi.fn(),
          error: vi.fn(),
          info: vi.fn(),
          verbose: vi.fn(),
          warn,
        }, DiagLogLevel.WARN)

        // When:
        inEnded(() => sut.event({
          ...origin,
          error: new Error(faker.lorem.sentence()),
          name: 'exception',
        }))
        diag.disable()

        // Then:
        expect(warn).not.toHaveBeenCalled()
      })

    })

    describe('when span attributes hold undefined', () => {

      it('should leave them out', () => {
        // When:
        sut.span({
          attributes: {
            'invoice.id': id,
            'invoice.note': undefined,
          },
          function: origin.function,
          name: origin.function,
          scope: origin.scope,
        }, span => span.end({ status: 'ok' }))

        // Then:
        expect(harness.spans()[0]?.attributes).toEqual({
          'code.function.name': origin.function,
          'invoice.id': id,
          'ts_foundation.scope': origin.scope,
        })
      })

    })

    describe('when the call is canceled', () => {

      it('should add a canceled event and leave the status unset', async () => {
        // Given:
        body.mockRejectedValue(new OperationCanceledIssue())

        const sut = Fn.Trace()(async function load (key: string): Promise<string> {
          return body(key)
        })

        // When:
        const result = sut(id)

        // Then:
        await expect(result).rejects.toBeInstanceOf(OperationCanceledIssue)
        expect(harness.spans()).toEqual([expect.objectContaining({
          events: [expect.objectContaining({ name: 'canceled' })],
          status: { code: SpanStatusCode.UNSET },
        })])
      })

    })

    describe('when no tracer or meter is given', () => {

      it('should run the call under the global API', () => {
        // Given:
        const global = otelTelemetry()

        // When:
        const result = global.span({
          attributes: {},
          function: origin.function,
          name: origin.function,
          scope: origin.scope,
        }, span => {
          span.end({ status: 'ok' })

          return value
        })

        // Then:
        expect(result).toBe(value)
        expect(harness.spans()).toEqual([])
      })

    })

  })

  describe('error paths', () => {

    describe('when a traced call fails', () => {

      it('should record the error and set the status with its type', async () => {
        // Given:
        const error = new RangeError(faker.lorem.sentence())

        body.mockRejectedValue(error)

        const sut = Fn.Trace()(async function load (key: string): Promise<string> {
          return body(key)
        })

        // When:
        const result = sut(id)

        // Then:
        await expect(result).rejects.toBe(error)
        expect(harness.spans()).toEqual([expect.objectContaining({
          attributes: expect.objectContaining({ 'error.type': 'RangeError' }),
          events: [expect.objectContaining({
            attributes: {
              'exception.message': error.message,
              'exception.stacktrace': error.stack,
              'exception.type': 'RangeError',
            },
            name: 'exception',
          })],
          status: {
            code: SpanStatusCode.ERROR,
            message: error.message,
          },
        })])
      })

      it('should record an error TryCatch rethrew once', async () => {
        // Given:
        body.mockRejectedValue(new Error(faker.lorem.sentence()))

        const sut = Fn.Trace()(Fn.TryCatch()(async function load (key: string): Promise<string> {
          return body(key)
        }))

        // When:
        const result = sut(id)

        // Then:
        await expect(result).rejects.toBeDefined()
        expect(harness.spans()[0]?.events).toEqual([expect.objectContaining({ name: 'exception' })])
      })

      it('should type an error without a name as _OTHER', () => {
        // Given:
        const message = faker.lorem.sentence()

        // When:
        sut.span({
          attributes: {},
          function: origin.function,
          name: origin.function,
          scope: origin.scope,
        }, span => span.end({
          error: {
            message,
            name: '',
          },
          status: 'error',
        }))

        // Then:
        expect(harness.spans()).toEqual([expect.objectContaining({
          attributes: expect.objectContaining({ 'error.type': '_OTHER' }),
          status: {
            code: SpanStatusCode.ERROR,
            message,
          },
        })])
      })

      it('should record a thrown value that is not an error by its string', () => {
        // When:
        sut.span({
          attributes: {},
          function: origin.function,
          name: origin.function,
          scope: origin.scope,
        }, span => span.end({
          error: 'refused',
          status: 'error',
        }))

        // Then:
        expect(harness.spans()).toEqual([expect.objectContaining({
          attributes: expect.objectContaining({ 'error.type': '_OTHER' }),
          events: [expect.objectContaining({ attributes: { 'exception.message': 'refused' } })],
          status: {
            code: SpanStatusCode.ERROR,
            message: 'refused',
          },
        })])
      })

    })

  })

})

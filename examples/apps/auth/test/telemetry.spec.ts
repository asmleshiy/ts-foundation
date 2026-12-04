import { faker } from '@faker-js/faker'
import { AuthRole } from '@packages/auth'
import { API_KEY_HEADER, apiKeyHashOf } from '@packages/auth/api-key'
import { Pool } from 'pg'
import request from 'supertest'
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import {
  AuthProcesses,
  buildAuth,
  createAuthDatabase,
} from './helpers/auth-processes'
import type { ReceivedSpan } from './helpers/otlp-receiver'
import { OtlpReceiver } from './helpers/otlp-receiver'

const ROUTE = '/api-keys/me' as const

const WAIT = {
  interval: 100,
  timeout: 10_000,
} as const

/**
 * Short export intervals, so what the process records reaches the receiver within the test.
 */
const EXPORT_ENV = Object.freeze({
  OTEL_BSP_SCHEDULE_DELAY: '100',
  OTEL_EXPORTER_OTLP_PROTOCOL: 'http/json',
  OTEL_LOG_LEVEL: 'error',
  OTEL_METRIC_EXPORT_INTERVAL: '200',
  OTEL_METRIC_EXPORT_TIMEOUT: '200',
  OTEL_SDK_DISABLED: 'false',
} as const)

describe('auth telemetry', () => {

  let sut: AuthProcesses

  let database: Pool
  let receiver: OtlpReceiver
  let project: string
  let url: string

  /**
   * The spans of the trace one of whose spans names `ROUTE` in an attribute: the request's.
   */
  const routeTrace = (): ReceivedSpan[] => {
    const spans = receiver.spans()
    const traceId = spans.find(({ attributes }) => Object.values(attributes).some(value => value.endsWith(ROUTE)))
      ?.trace_id

    return spans.filter(({ trace_id }) => trace_id === traceId)
  }

  const insertKey = async (role: AuthRole): Promise<string> => {
    const key = `ak_${ faker.string.alphanumeric(43) }`

    await database.query(
      'insert into api_keys (name, role, key_hash, key_prefix) values ($1, $2, $3, $4)',
      [faker.lorem.word(), role, apiKeyHashOf(key), key.slice(0, 10)],
    )

    return key
  }

  beforeAll(async () => {
    const name = `auth_telemetry_${ faker.string.alphanumeric(8).toLowerCase() }`

    await buildAuth()

    const databaseUrl = await createAuthDatabase(name)

    database = new Pool({ connectionString: databaseUrl })
    receiver = new OtlpReceiver()
    project = `auth-${ faker.string.alphanumeric(8).toLowerCase() }`

    sut = new AuthProcesses({
      database_url: databaseUrl,
      env: {
        ...EXPORT_ENV,
        OTEL_EXPORTER_OTLP_ENDPOINT: await receiver.listen(),
      },
      instrumented: true,
      project,
    })
    ;[url] = await sut.start(1) as [string]

    const key = await insertKey(AuthRole.Viewer)
    const response = await request(url)
      .get(ROUTE)
      .set('x-forwarded-for', faker.internet.ipv4())
      .set(API_KEY_HEADER, key)

    expect(response.status).toBe(200)
  }, 60_000)

  afterAll(async () => {
    await sut.stop()
    await database.end()
    await receiver.close()
  }, 30_000)

  describe('when a request verifies an API key', () => {

    it('should send one trace spanning the HTTP server, the Fastify route, Redis and PostgreSQL', async () => {
      // Then: the request's trace holds a span of each instrumentation
      await vi.waitFor(() => expect(routeTrace().map(({ scope }) => scope)).toEqual(expect.arrayContaining([
        '@fastify/otel',
        '@opentelemetry/instrumentation-http',
        '@opentelemetry/instrumentation-ioredis',
        '@opentelemetry/instrumentation-pg',
      ])), WAIT)
    })

    it('should name the spans by the project', async () => {
      // Then:
      await vi.waitFor(() => expect(routeTrace().map(({ service }) => service)).toContain(project), WAIT)
      expect(new Set(routeTrace().map(({ service }) => service))).toEqual(new Set([project]))
    })

    it('should send the library\'s metrics', async () => {
      // Then: the verification's shared cache was counted
      await vi.waitFor(() => expect(receiver.metricNames()).toContain('ts_foundation.cache.requests'), WAIT)
    })

  })

})

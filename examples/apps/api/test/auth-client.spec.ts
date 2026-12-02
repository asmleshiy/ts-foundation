import { setTimeout as sleep } from 'node:timers/promises'

import { Project } from '@examples/project'
import { faker } from '@faker-js/faker'
import {
  Controller,
  Get,
  INestApplication,
  Logger,
  Module,
} from '@nestjs/common'
import type { AuthCaller } from '@packages/auth'
import { Auth, AuthRole } from '@packages/auth'
import { API_KEY_HEADER } from '@packages/auth/api-key'
import { IssueCode } from '@ts-foundation/core/exceptions'
import type { FastifyInstance } from 'fastify'
import Fastify from 'fastify'
import request from 'supertest'
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import { AppModule } from '../src/app/app.module'

const pinoError = vi.hoisted(() => vi.fn())

vi.mock('pino', async original => ({
  ...await original<typeof import('pino')>(),
  pino: () => ({
    debug: vi.fn(),
    error: pinoError,
    flush: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
  }),
}))

/**
 * What the stub `auth` does on one call: answer a status, after a delay, or drop the connection unanswered.
 */
type StubReply = {
  delay_ms?: number
  drop?: boolean
  status: number
}

type StubCall = {
  ip: string
  key: string
}

/**
 * A route of the spec's own behind `api`'s guard: `api` has no feature routes yet.
 */
@Controller('guarded')
class GuardedController {

  @Auth.Role(AuthRole.Viewer)
  @Get()
  caller (
    @Auth.Caller() caller: AuthCaller,
  ): AuthCaller {
    return caller
  }

}

@Module({
  controllers: [GuardedController],
  imports: [AppModule],
})
class GuardedAppModule {}

describe('the key verification of api', () => {

  let sut: INestApplication

  let stub: FastifyInstance
  let url: string

  const calls: StubCall[] = []
  const callers = new Map<string, AuthCaller>()
  const replies = new Map<string, StubReply[]>()

  /**
   * A key the stub answers with `replies` in turn, the last one for every call after.
   */
  const keyOf = (...answers: StubReply[]): string => {
    const key = `ak_${ faker.string.alphanumeric(43) }`

    replies.set(key, answers)
    callers.set(key, {
      id: faker.string.uuid(),
      name: faker.lorem.word(),
      role: AuthRole.Viewer,
    })

    return key
  }

  const callsOf = (key: string): StubCall[] => calls.filter(call => call.key === key)

  const get = (key: string | undefined, ip = faker.internet.ipv4()): request.Test => {
    const call = request(url)
      .get('/guarded')
      .set('x-forwarded-for', ip)

    return key === undefined ? call : call.set(API_KEY_HEADER, key)
  }

  beforeAll(async () => {
    stub = Fastify({ forceCloseConnections: true })
    stub.get('/api-keys/me', async (req, reply) => {
      const key = String(req.headers[API_KEY_HEADER])
      const queue = replies.get(key) ?? [{ status: 401 }]
      const { delay_ms, drop, status } = (queue.length > 1 ? queue.shift() : queue[0]) as StubReply

      calls.push({
        ip: String(req.headers['x-forwarded-for']),
        key,
      })

      if (delay_ms) await sleep(delay_ms)

      if (drop) {
        reply.hijack()
        req.raw.socket.destroy()

        return
      }

      return reply
        .status(status)
        .send(status === 200 ? { data: callers.get(key) } : { status })
    })

    Logger.overrideLogger(false)
    vi.stubEnv('AUTH_CLIENT_URL', await stub.listen({
      host: '127.0.0.1',
      port: 0,
    }))
    vi.stubEnv('PROJECT_NAME', `api-${ faker.string.alphanumeric(8).toLowerCase() }`)
    vi.stubEnv('PROJECT_ENV', 'dev')
    vi.stubEnv('PROJECT_PORT', '0')

    sut = await Project.bootstrap({ module: GuardedAppModule })
    url = await sut.getUrl()
  })

  beforeEach(() => {
    pinoError.mockReset()
  })

  afterAll(async () => {
    await sut.close()
    await stub.close()
    vi.unstubAllEnvs()
  })

  describe('happy path', () => {

    describe('when auth knows the key', () => {

      it('should let the request through as the key\'s caller', async () => {
        // Given:
        const key = keyOf({ status: 200 })

        // When:
        const response = await get(key)

        // Then:
        expect(response.status).toBe(200)
        expect(response.body.data).toEqual(callers.get(key))
      })

      it('should forward the client\'s IP to auth', async () => {
        // Given:
        const key = keyOf({ status: 200 })
        const ip = faker.internet.ipv4()

        // When:
        await get(key, ip)

        // Then:
        expect(callsOf(key)).toEqual([{
          ip,
          key,
        }])
      })

    })

    describe('when one key is verified again', () => {

      it.each<[string, StubReply, number]>([
        ['a known key', { status: 200 }, 200],
        ['an unknown key', { status: 401 }, 401],
      ])('should ask auth once for %s', async (_name, answer, status) => {
        // Given:
        const key = keyOf(answer)

        // When:
        const first = await get(key)
        const second = await get(key)

        // Then:
        expect([first.status, second.status]).toEqual([status, status])
        expect(callsOf(key)).toHaveLength(1)
      })

    })

  })

  describe('edge cases', () => {

    describe('when auth answers 503 once', () => {

      it('should try again and let the request through', async () => {
        // Given:
        const key = keyOf({ status: 503 }, { status: 200 })

        // When:
        const response = await get(key)

        // Then:
        expect(response.status).toBe(200)
        expect(callsOf(key)).toHaveLength(2)
      })

    })

    describe('when the request has no key', () => {

      it('should answer 401 without asking auth', async () => {
        // Given:
        const asked = calls.length

        // When:
        const response = await get(undefined)

        // Then:
        expect(response.status).toBe(401)
        expect(calls).toHaveLength(asked)
      })

    })

  })

  describe('error paths', () => {

    describe('when auth limits the client', () => {

      it('should pass its 429 on without trying again', async () => {
        // Given:
        const key = keyOf({ status: 429 })

        // When:
        const response = await get(key)

        // Then:
        expect(response.status).toBe(429)
        expect(callsOf(key)).toHaveLength(1)
      })

      it('should NOT log the 429 as an error', async () => {
        // Given:
        const key = keyOf({ status: 429 })

        // When:
        await get(key)

        // Then:
        expect(pinoError).not.toHaveBeenCalled()
      })

    })

    describe('when auth fails on every attempt', () => {

      it.each<[string, StubReply]>([
        ['answers 503', { status: 503 }],
        ['drops the connection', {
          drop: true,
          status: 200,
        }],
      ])('should answer 503 when auth %s on all three attempts', async (_name, answer) => {
        // Given:
        const key = keyOf(answer)

        // When:
        const response = await get(key)

        // Then:
        expect(response.status).toBe(503)
        expect(callsOf(key)).toHaveLength(3)
      })

      it('should log the failure once, with the client\'s IP and without the key', async () => {
        // Given:
        const key = keyOf({ status: 503 })
        const ip = faker.internet.ipv4()

        // When:
        await get(key, ip)

        // Then:
        expect(pinoError).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
          args: expect.objectContaining({ ip }),
          code: IssueCode.UpstreamUnavailable,
          method: 'me',
          sender: 'AuthClientProvider',
        }))
        expect(JSON.stringify(pinoError.mock.calls)).not.toContain(key)
      })

      it('should answer 504 when every attempt outlasts the deadline', async () => {
        // Given:
        const key = keyOf({
          delay_ms: 2_500,
          status: 200,
        })

        // When:
        const response = await get(key)

        // Then:
        expect(response.status).toBe(504)
        expect(callsOf(key)).toHaveLength(3)
      }, 15_000)

    })

  })

})

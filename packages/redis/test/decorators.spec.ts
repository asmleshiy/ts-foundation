import { faker } from '@faker-js/faker'
import { Method } from '@ts-foundation/core/decorators'
import { TsFoundation } from '@ts-foundation/core/lifecycle'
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

import { redisStores } from '../src'

import {
  CONTAINER_TIMEOUT_MS,
  REDIS_TARGETS,
  StartedRedis,
} from './helpers/containers'

const PER_MS = 300

describe.each(REDIS_TARGETS)('shared decorators on %s', (_name, start) => {

  let redis: StartedRedis
  let run: Mock
  let value: string

  /**
   * One process: each call declares the decorated methods anew, so only the store is shared.
   */
  const podOf = () => {

    class Target {

      @Method.Instance({
        shared: 'e2e.config',
        ttl_ms: 60_000,
      })
      async config (): Promise<string> {
        return run(this)
      }

      @Method.Single({ shared: 'e2e.sync' })
      async sync (): Promise<string | undefined> {
        return run(this)
      }

      @Method.Throttle({
        limit: 1,
        per_ms: PER_MS,
        shared: 'e2e.api',
        timeout_ms: PER_MS * 3,
      })
      async call (): Promise<void> {
        await run(this)
      }

      @Method.BulkEmitter<string>({
        per_ms: PER_MS,
        shared: 'e2e.events',
      })
      async send (events: string[]): Promise<void> {
        await run(this, events)
      }

    }

    return new Target()
  }

  beforeAll(async () => {
    redis = await start()
  }, CONTAINER_TIMEOUT_MS)

  afterAll(async () => {
    await redis.stop()
  })

  beforeEach(() => {
    run = vi.fn()
    value = faker.string.alpha(10)

    TsFoundation.setup({
      stores: redisStores({
        client: redis.client,
        prefix: `e2e-${ faker.string.alphanumeric(8) }:`,
      }),
    })
  })

  afterEach(async () => {
    await TsFoundation.dispose()
    TsFoundation.setup({
      stores: {
        cache: undefined,
        lock: undefined,
        queue: undefined,
        rate: undefined,
      },
    })
  })

  it('should let Instance read a result another process cached', async () => {
    // Given:
    run.mockResolvedValue(value)
    await podOf().config()

    // When:
    const sut = await podOf().config()

    // Then:
    expect(sut).toBe(value)
    expect(run).toHaveBeenCalledOnce()
  })

  it('should let Single skip while another process runs', async () => {
    // Given:
    let finish: (result: string) => void = () => undefined

    run.mockReturnValueOnce(new Promise<string>(resolve => { finish = resolve }))

    const running = podOf().sync()

    await vi.waitFor(() => expect(run).toHaveBeenCalledOnce())

    // When:
    const sut = await podOf().sync()

    // Then:
    expect(sut).toBeUndefined()

    finish(value)
    await expect(running).resolves.toBe(value)
  })

  it('should let Throttle hold the limit across processes', async () => {
    // Given:
    const startedAt = Date.now()

    await podOf().call()

    // When:
    await podOf().call()

    // Then:
    expect(Date.now() - startedAt).toBeGreaterThanOrEqual(PER_MS - 50)
  })

  it('should let BulkEmitter send the entries of two processes in one batch', async () => {
    // Given:
    const [first, second] = [faker.string.alpha(8), faker.string.alpha(8)]

    // When:
    await podOf().send([first])
    await podOf().send([second])

    // Then:
    await vi.waitFor(() => expect(run).toHaveBeenCalledExactlyOnceWith(expect.anything(), [first, second]), { timeout: PER_MS * 5 })
  })

})

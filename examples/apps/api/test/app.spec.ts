import { Project } from '@examples/project'
import { INestApplication, Logger } from '@nestjs/common'
import { Config } from '@ts-foundation/config'
import request from 'supertest'
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import { AppModule } from '../src/app/app.module'

vi.mock('pino', async original => ({
  ...await original<typeof import('pino')>(),
  pino: () => ({
    debug: vi.fn(),
    error: vi.fn(),
    flush: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
  }),
}))

describe(AppModule, () => {

  let sut: INestApplication

  let url: string

  beforeAll(async () => {
    Logger.overrideLogger(false)
    vi.stubEnv('AUTH_CLIENT_URL', 'http://localhost:3001')
    vi.stubEnv('PROJECT_NAME', 'some-project')
    vi.stubEnv('PROJECT_ENV', 'dev')
    vi.stubEnv('PROJECT_PORT', '0')

    sut = await Project.bootstrap({ module: AppModule })
    url = await sut.getUrl()
  })

  afterAll(async () => {
    await sut.close()
    vi.unstubAllEnvs()
  })

  describe('when the health route is called', () => {

    it('should answer that the app is up', async () => {
      // When:
      const response = await request(url).get('/health')

      // Then:
      expect(response.status).toBe(200)
      expect(response.body).toEqual({
        data: { status: 'ok' },
        request_id: expect.any(String),
        timestamp: expect.any(Number),
      })
    })

  })

  describe('when its variables are listed', () => {

    it('should match envars.md', async () => {
      // Then:
      await expect(Config.markdown()).toMatchFileSnapshot('../envars.md')
    })

  })

})

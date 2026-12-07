import { INestApplication } from '@nestjs/common'
import { FastifyAdapter } from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
} from 'vitest'

import { HealthModule } from '..'

describe(HealthModule, () => {

  let sut: INestApplication

  let url: string

  beforeAll(async () => {
    const moduleRef = await Test
      .createTestingModule({ imports: [HealthModule.forRoot()] })
      .compile()

    sut = moduleRef.createNestApplication(new FastifyAdapter())
    await sut.listen(0, '127.0.0.1')
    url = await sut.getUrl()
  })

  afterAll(async () => {
    await sut.close()
  })

  describe('when GET /health is called', () => {

    it('should answer that the app is up', async () => {
      // When:
      const response = await request(url).get('/health')

      // Then:
      expect(response.status).toBe(200)
      expect(response.body).toEqual({ status: 'ok' })
    })

  })

})

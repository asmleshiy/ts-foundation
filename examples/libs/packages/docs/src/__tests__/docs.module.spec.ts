import { AppEnv } from '@examples/core'
import {
  Body,
  Controller,
  Get,
  HttpCode,
  INestApplication,
  Logger,
  Post,
  Type,
  Version,
  VERSION_NEUTRAL,
  VersioningType,
} from '@nestjs/common'
import { FastifyAdapter } from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import type { BootstrapManager } from '@packages/bootstrap'
import { BOOTSTRAP_MANAGER, BootstrapModule } from '@packages/bootstrap'
import { NotFoundFailure, TypeFailure } from '@ts-foundation/core/exceptions'
import { TsFoundation } from '@ts-foundation/core/lifecycle'
import { Field } from '@ts-foundation/schema'
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
} from 'vitest'

import { Docs, DocsModule } from '..'
import { DocsProvider } from '../providers/docs.provider'
import { routesOf } from '../utils/routes'

const FirstAccount = (() => {
  class SomeAccount {

    @Field.Uuid()
    id: string

  }

  return SomeAccount
})()

const SecondAccount = (() => {
  class SomeAccount {

    @Field.String()
    name: string

  }

  return SomeAccount
})()

@Controller(['first', 'second'])
class ManyPathsController {

  @HttpCode(202)
  @Post(['one', 'two'])
  accept (): void {
    return undefined
  }

}

class SomeItem {

  @Field.String()
  name: string

}

@Controller('inputs')
class InputsController {

  @Post('item')
  item (
    @Body('item') item: SomeItem,
  ): SomeItem {
    return item
  }

  @Post('raw')
  raw (
    @Body() body: Record<string, unknown>,
  ): Record<string, unknown> {
    return body
  }

}

@Controller()
class RootController {

  @Get()
  root (): void {
    return undefined
  }

  @Docs.Route({
    errors: { 404: 'Nothing here' },
    responses: {
      409: {
        description: 'Taken',
        schema: { type: 'object' },
      },
    },
  })
  @Get('missing')
  missing (): void {
    return undefined
  }

}

@Controller('accounts')
class SameNamesController {

  @Docs.Route({ response: FirstAccount })
  @Get('first')
  first (): void {
    return undefined
  }

  @Docs.Route({ response: SecondAccount })
  @Get('second')
  second (): void {
    return undefined
  }

}

@Controller('ping')
class VersionedController {

  @Get()
  ping (): void {
    return undefined
  }

  @Version('2')
  @Get()
  pingTwo (): void {
    return undefined
  }

  @Version(['2', '3'])
  @Get('both')
  both (): void {
    return undefined
  }

  @Version(VERSION_NEUTRAL)
  @Get('any')
  any (): void {
    return undefined
  }

}

@Controller({
  path: 'third',
  version: '3',
})
class ThirdController {

  @Get()
  third (): void {
    return undefined
  }

}

@Controller({
  path: 'ninth',
  version: '9',
})
class NinthController {

  @Get()
  ninth (): void {
    return undefined
  }

}

@Controller({
  path: 'tenth',
  version: '10',
})
class TenthController {

  @Get()
  tenth (): void {
    return undefined
  }

}

const VERSION_HEADER = 'x-api-version'

type BootArgs = {
  controllers: Type[]
  env: AppEnv
}

type Booted = {
  app: INestApplication
  created: () => Promise<void>
  provider: DocsProvider
}

const boot = async ({ controllers, env }: BootArgs): Promise<Booted> => {
  const moduleRef = await Test
    .createTestingModule({
      controllers,
      imports: [
        BootstrapModule.forRoot(),
        DocsModule.forRoot({ version_header: VERSION_HEADER }),
      ],
    })
    .compile()
  const app = moduleRef.createNestApplication(new FastifyAdapter())

  app.enableVersioning({
    header: VERSION_HEADER,
    type: VersioningType.HEADER,
  })
  await app.init()

  return {
    app,
    created: () => app
      .get<BootstrapManager>(BOOTSTRAP_MANAGER)
      .created({
        app,
        settings: {
          env,
          port: 0,
          project: 'some-project',
        },
      }),
    provider: app.get(DocsProvider),
  }
}

describe(DocsModule, () => {

  beforeAll(() => {
    Logger.overrideLogger(false)
  })

  afterAll(() => {
    TsFoundation.reset()
  })

  describe('when the app starts outside production', () => {

    let sut: Booted

    beforeAll(async () => {
      sut = await boot({
        controllers: [InputsController, ManyPathsController, RootController],
        env: AppEnv.Dev,
      })
      await sut.created()
    })

    afterAll(async () => {
      await sut.app.close()
    })

    it('should version the document v0.0.0 when the project has no version', () => {
      // Then:
      expect(sut.provider.document({}).info).toEqual({
        title: 'some-project',
        version: 'v0.0.0',
      })
    })

    it('should document a route once per path of the controller and the route', () => {
      // Then:
      expect(Object.keys(sut.provider.document({}).paths)).toEqual([
        '/inputs/item',
        '/inputs/raw',
        '/first/one',
        '/first/two',
        '/second/one',
        '/second/two',
        '/',
        '/missing',
      ])
    })

    it('should document an error by its description alone when the app gives no error body', () => {
      // Then:
      expect(sut.provider.document({}).paths['/missing']?.get?.responses).toHaveProperty('404', { description: 'Nothing here' })
    })

    it('should document an answer of responses with its own body', () => {
      // Then:
      expect(sut.provider.document({}).paths['/missing']?.get?.responses).toHaveProperty('409', {
        content: { 'application/json': { schema: { type: 'object' } } },
        description: 'Taken',
      })
    })

    it('should answer a route with its @HttpCode status', () => {
      // Then:
      expect(Object.keys(sut.provider.document({}).paths['/first/one']?.post?.responses ?? {})).toEqual(['202'])
    })

    it('should give the page its one document when no route has a version', () => {
      // When:
      const html = sut.provider.page({ nonce: 'some-nonce' })

      // Then:
      expect(html).toContain('{"url":"/docs/openapi.json"}')
    })

    it('should not document a body read by one key as the whole body', () => {
      // Then:
      expect(sut.provider.document({}).paths['/inputs/item']?.post).not.toHaveProperty('requestBody')
    })

    it('should not document a body of no Field class', () => {
      // Then:
      expect(sut.provider.document({}).paths['/inputs/raw']?.post).not.toHaveProperty('requestBody')
    })

    it('should give no tag to a route of a controller without a path', () => {
      // Then:
      expect(sut.provider.document({}).paths['/']?.get).not.toHaveProperty('tags')
    })

  })

  describe('when routes have versions', () => {

    let sut: Booted

    const headerOf = (version: string): object => ({
      in: 'header',
      name: VERSION_HEADER,
      required: true,
      schema: {
        const: version,
        type: 'string',
      },
    })

    beforeAll(async () => {
      sut = await boot({
        controllers: [ThirdController, VersionedController],
        env: AppEnv.Dev,
      })
      await sut.created()
    })

    afterAll(async () => {
      await sut.app.close()
    })

    it('should document the routes without a version, and neutral ones, in the default document', () => {
      // When:
      const { paths } = sut.provider.document({})

      // Then:
      expect(Object.keys(paths)).toEqual(['/ping', '/ping/any'])
      expect(paths['/ping']?.get).not.toHaveProperty('parameters')
    })

    it('should document a version\'s routes with its header in its own document', () => {
      // When:
      const { paths } = sut.provider.document({ version: '2' })

      // Then:
      expect(Object.keys(paths)).toEqual(['/ping', '/ping/both', '/ping/any'])
      expect(paths['/ping']?.get?.parameters).toEqual([headerOf('2')])
      expect(paths['/ping/both']?.get?.parameters).toEqual([headerOf('2')])
    })

    it('should document a neutral route without the header', () => {
      // When:
      const { paths } = sut.provider.document({ version: '2' })

      // Then:
      expect(paths['/ping/any']?.get).not.toHaveProperty('parameters')
    })

    it('should take a controller\'s version for its routes', () => {
      // When:
      const { paths } = sut.provider.document({ version: '3' })

      // Then:
      expect(Object.keys(paths)).toEqual(['/third', '/ping/both', '/ping/any'])
    })

    it('should list every document on the page', () => {
      // When:
      const html = sut.provider.page({ nonce: 'some-nonce' })

      // Then:
      expect(html).toContain(JSON.stringify({
        sources: [
          {
            slug: 'default',
            title: 'some-project',
            url: '/docs/openapi.json',
            default: true,
          },
          {
            slug: 'v2',
            title: 'some-project v2',
            url: '/docs/openapi.json?version=2',
          },
          {
            slug: 'v3',
            title: 'some-project v3',
            url: '/docs/openapi.json?version=3',
          },
        ],
      }))
    })

    it('should throw NotFoundFailure for a version no route names', () => {
      // Then:
      expect(() => sut.provider.document({ version: '9' })).toThrow(NotFoundFailure)
    })

  })

  describe('when every route has one version', () => {

    let sut: Booted

    beforeAll(async () => {
      sut = await boot({
        controllers: [ThirdController],
        env: AppEnv.Dev,
      })
      await sut.created()
    })

    afterAll(async () => {
      await sut.app.close()
    })

    it('should give the page that version\'s document alone, the empty one left out', () => {
      // When:
      const html = sut.provider.page({ nonce: 'some-nonce' })

      // Then:
      expect(html).toContain('{"url":"/docs/openapi.json?version=3"}')
    })

  })

  describe('when routes have versions only', () => {

    let sut: Booted

    beforeAll(async () => {
      sut = await boot({
        controllers: [NinthController, TenthController],
        env: AppEnv.Dev,
      })
      await sut.created()
    })

    afterAll(async () => {
      await sut.app.close()
    })

    it('should list the versions in their order, opening on the latest', () => {
      // When:
      const html = sut.provider.page({ nonce: 'some-nonce' })

      // Then:
      expect(html).toContain(JSON.stringify({
        sources: [
          {
            slug: 'v9',
            title: 'some-project v9',
            url: '/docs/openapi.json?version=9',
          },
          {
            slug: 'v10',
            title: 'some-project v10',
            url: '/docs/openapi.json?version=10',
            default: true,
          },
        ],
      }))
    })

  })

  describe('when the app starts in production', () => {

    let sut: Booted

    beforeAll(async () => {
      sut = await boot({
        controllers: [RootController],
        env: AppEnv.Prod,
      })
      await sut.created()
    })

    afterAll(async () => {
      await sut.app.close()
    })

    it('should build nothing, the document throwing NotFoundFailure', () => {
      // Then:
      expect(() => sut.provider.document({})).toThrow(NotFoundFailure)
    })

    it('should throw NotFoundFailure for the page too', () => {
      // Then:
      expect(() => sut.provider.page({ nonce: 'some-nonce' })).toThrow(NotFoundFailure)
    })

  })

  describe('when the document cannot be built', () => {

    let sut: Booted

    beforeAll(async () => {
      sut = await boot({
        controllers: [SameNamesController],
        env: AppEnv.Dev,
      })
    })

    afterAll(async () => {
      await sut.app.close()
    })

    afterEach(() => {
      TsFoundation.reset()
    })

    it('should stop the startup with the failure', async () => {
      // When:
      const created = sut.created()

      // Then:
      await expect(created).rejects.toThrow(new TypeFailure({ message: 'Schema.openapi: two classes are named SomeAccount' }))
    })

  })

  describe(routesOf.name, () => {

    describe('when a method is no route', () => {

      it('should give no operation', () => {
        // Then:
        expect(routesOf({
          Controller: RootController,
          key: 'constructor',
        })).toEqual([])
      })

    })

  })

})

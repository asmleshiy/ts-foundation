import {
  Controller,
  Get,
  Query,
  Res,
} from '@nestjs/common'
import type { FastifyReply } from 'fastify'

import { DOCS_DOCUMENT_PATH, DOCS_PATH } from '../../const/docs.const'
import { Docs } from '../../decorators/docs.decorators'

import { DocsResponseProvider } from './docs-response.provider'

/**
 * @description Serves the Scalar page at `/docs` and the OpenAPI documents at `/docs/openapi.json`, that of a version
 * at `?version=<version>`, all sent as they are, outside the `ApiResponse` envelope.
 */
@Docs.Exclude()
@Controller(DOCS_PATH)
export class DocsController {

  constructor (
    private readonly responseProvider: DocsResponseProvider,
  ) {}

  @Get()
  page (
    @Res() reply: FastifyReply,
  ): void | never {
    const { html, policy } = this.responseProvider.page()

    reply
      .header('content-security-policy', policy)
      .type('text/html; charset=utf-8')
      .send(html)
  }

  @Get(DOCS_DOCUMENT_PATH)
  document (
    @Query('version') version: string | undefined,
    @Res() reply: FastifyReply,
  ): void | never {
    reply.send(this.responseProvider.document({ version }))
  }

}

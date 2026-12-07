import { randomBytes } from 'node:crypto'

import { Injectable } from '@nestjs/common'
import type { OpenApiDocument } from '@ts-foundation/openapi'

import { DocsProvider } from '../../providers/docs.provider'
import type { DocsPage } from '../../types/docs.types'

type DocumentArgs = {
  version?: string
}

/**
 * @description Lets the page's two scripts run by their nonce, Scalar's styles, fonts and images from anywhere, and its
 * requests to this app only; it replaces the app's policy for this page alone.
 */
const policyOf = (nonce: string): string => [
  'default-src \'self\'',
  `script-src 'nonce-${ nonce }'`,
  'style-src \'self\' \'unsafe-inline\' https:',
  'font-src \'self\' data: https:',
  'img-src \'self\' data: https:',
  'connect-src \'self\'',
].join('; ')

/**
 * @description What `DocsController` answers: the document and the page of `DocsProvider`, the page with a Content
 * Security Policy of its own. Docs not built throw `NotFoundFailure`, which `ExceptionsFilter` answers with 404.
 */
@Injectable()
export class DocsResponseProvider {

  constructor (
    private readonly provider: DocsProvider,
  ) {}

  document ({ version }: DocumentArgs): OpenApiDocument | never {
    return this.provider.document({ version })
  }

  page (): DocsPage | never {
    const nonce = randomBytes(16).toString('base64')

    return {
      html: this.provider.page({ nonce }),
      policy: policyOf(nonce),
    }
  }

}

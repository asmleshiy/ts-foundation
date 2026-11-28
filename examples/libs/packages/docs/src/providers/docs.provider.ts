import type { Type } from '@nestjs/common'
import { Inject, Injectable } from '@nestjs/common'
import { DiscoveryService, MetadataScanner } from '@nestjs/core'
import type { BootstrapHookArgs } from '@packages/bootstrap'
import { Bootstrap } from '@packages/bootstrap'
import { NotFoundFailure } from '@ts-foundation/core/exceptions'
import type {
  OpenApiDocument,
  OpenApiInfo,
  OpenApiOperation,
  OpenApiPageSource,
} from '@ts-foundation/openapi'
import { OpenApi } from '@ts-foundation/openapi'
import type { JsonSchema } from '@ts-foundation/schema'

import {
  DOCS_DOCUMENT_PATH,
  DOCS_EXCLUDE_METADATA,
  DOCS_OPTIONS,
  DOCS_PATH,
} from '../const/docs.const'
import type { DocsForRootArgs, DocsRoute } from '../types/docs.types'
import { routesOf } from '../utils/routes'

type Built = {
  documents: ReadonlyMap<string, OpenApiDocument>
  title: string
}

type DocumentArgs = {
  version?: string
}

type OperationsArgs = {
  routes: readonly DocsRoute[]
  version: string
  version_header: string | undefined
}

type PageArgs = {
  nonce: string
}

type SourceArgs = {
  key: string
  title: string
}

/**
 * @description The key of the document of the routes without a version.
 */
const UNVERSIONED = ''

const DOCUMENT_URL = `/${ DOCS_PATH }/${ DOCS_DOCUMENT_PATH }`

const urlOf = (key: string): string => key === UNVERSIONED
  ? DOCUMENT_URL
  : `${ DOCUMENT_URL }?version=${ encodeURIComponent(key) }`

const sourceOf = ({ key, title }: SourceArgs): OpenApiPageSource => key === UNVERSIONED
  ? {
    slug: 'default',
    title,
    url: urlOf(key),
  }
  : {
    slug: `v${ key }`,
    title: `${ title } v${ key }`,
    url: urlOf(key),
  }

/**
 * @description Builds the app's OpenAPI documents in its `Bootstrap.OnCreate` hook, before the app listens, so a
 * document that cannot be built stops startup: from the routes of every controller but those `Docs.Exclude` leaves
 * out, named and versioned after the project. One document holds the routes without a version, one more each version
 * a route's `@Version` names, a `VERSION_NEUTRAL` route in every one; the operations of a version's document carry its
 * version header. The page lists the documents with routes. In production nothing is built, and the documents and the
 * page throw `NotFoundFailure`.
 */
@Injectable()
export class DocsProvider {

  private built?: Built

  constructor (
    @Inject(DOCS_OPTIONS)
    private readonly options: DocsForRootArgs,
    private readonly discoveryService: DiscoveryService,
    private readonly metadataScanner: MetadataScanner,
  ) {}

  @Bootstrap.OnCreate()
  onCreated ({ project }: BootstrapHookArgs): void {
    const { is_production, project: title, version } = project

    if (is_production) return

    const {
      error,
      version_header,
      ...args
    } = this.options
    const info: OpenApiInfo = {
      title,
      version: version ?? 'v0.0.0',
    }
    const routes = this.routes(error)
    const versions = [...new Set(routes.flatMap(({ versions: own }) => own))]
      .sort((first, second) => first.localeCompare(second, undefined, { numeric: true }))

    this.built = {
      documents: new Map([UNVERSIONED, ...versions].map(key => [key, OpenApi.document({
        ...args,
        info,
        operations: this.operationsOf({
          routes,
          version: key,
          version_header,
        }),
      })])),
      title,
    }
  }

  document ({ version = UNVERSIONED }: DocumentArgs): OpenApiDocument | never {
    const document = this
      .builtOrThrow()
      .documents
      .get(version)

    if (document === undefined) {
      throw new NotFoundFailure({
        args: { version },
        message: 'No docs of this version',
        method: 'document',
        sender: DocsProvider.name,
      })
    }

    return document
  }

  /**
   * @description The page listing the documents with routes, an empty one left out: alone, its one document; several,
   * opening on that of the routes without a version, or else the latest version's.
   */
  page ({ nonce }: PageArgs): string | never {
    const { documents, title } = this.builtOrThrow()
    const listed = [...documents]
      .filter(([, document]) => Object.keys(document.paths).length > 0)
      .map(([key]) => key)
    const [only] = listed

    if (listed.length <= 1) {
      return OpenApi.page({
        nonce,
        title,
        url: urlOf(only ?? UNVERSIONED),
      })
    }

    const opening = listed.includes(UNVERSIONED) ? UNVERSIONED : listed.at(-1)
    const sources = listed.map(key => ({
      ...sourceOf({
        key,
        title,
      }),
      ...key === opening ? { default: true } : {},
    }))

    return OpenApi.page({
      nonce,
      sources,
      title,
    })
  }

  private builtOrThrow (): Built | never {
    if (this.built === undefined) {
      throw new NotFoundFailure({
        message: 'The docs are not built in production',
        method: 'document',
        sender: DocsProvider.name,
      })
    }

    return this.built
  }

  /**
   * @description The operations of one document: for no version, the routes without one; for a version, those naming
   * it, with the version header; a `VERSION_NEUTRAL` route in both, without the header, as it answers any.
   */
  private operationsOf ({ routes, version, version_header }: OperationsArgs): OpenApiOperation[] {
    return routes
      .filter(({ neutral, versions }) => neutral
        || (version === UNVERSIONED ? versions.length === 0 : versions.includes(version)))
      .map(({ neutral, operation }) => {
        if (neutral || version === UNVERSIONED || version_header === undefined) return operation

        return {
          ...operation,
          parameters: [
            ...operation.parameters ?? [],
            {
              in: 'header',
              name: version_header,
              required: true,
              schema: {
                const: version,
                type: 'string',
              },
            },
          ],
        }
      })
  }

  private routes (error: JsonSchema | undefined): DocsRoute[] {
    return this.discoveryService
      .getControllers()
      .map(({ metatype }) => metatype as Type | null)
      .filter((Controller): Controller is Type => Controller !== null
        && Reflect.getMetadata(DOCS_EXCLUDE_METADATA, Controller) !== true)
      .flatMap(Controller => this.metadataScanner
        .getAllMethodNames(Controller.prototype)
        .flatMap(key => routesOf({
          Controller,
          error,
          key,
        })))
  }

}

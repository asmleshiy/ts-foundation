import { isSchemaClass } from '@examples/core'
import type { Type } from '@nestjs/common'
import { RequestMethod, VERSION_NEUTRAL } from '@nestjs/common'
import {
  HTTP_CODE_METADATA,
  METHOD_METADATA,
  PATH_METADATA,
  ROUTE_ARGS_METADATA,
  VERSION_METADATA,
} from '@nestjs/common/constants'
import { RouteParamtypes } from '@nestjs/common/enums/route-paramtypes.enum'
import type {
  OpenApiMethod,
  OpenApiOperation,
  OpenApiResponses,
} from '@ts-foundation/openapi'

import {
  DOCS_EXCLUDE_METADATA,
  DOCS_OPERATION_METADATA,
  DOCS_RESPONSES_METADATA,
} from '../const/docs.const'
import type {
  DocsOperationOptions,
  DocsResponseOptions,
  DocsRoute,
} from '../types/docs.types'

type Place = 'body' | 'params' | 'query'

type Version = string | typeof VERSION_NEUTRAL

type RouteArg = {
  data?: unknown
  index: number
}

type RouteArgs = {
  Controller: Type
  key: string
}

type ResponsesArgs = {
  handler: object
  method: OpenApiMethod
}

type VersionsArgs = {
  Controller: Type
  handler: object
}

type Inputs = Partial<Pick<OpenApiOperation, Place>>

const METHODS: ReadonlySet<string> = new Set<OpenApiMethod>(['delete', 'get', 'head', 'options', 'patch', 'post', 'put'])

const PLACES: Readonly<Partial<Record<number, Place>>> = {
  [RouteParamtypes.BODY]: 'body',
  [RouteParamtypes.PARAM]: 'params',
  [RouteParamtypes.QUERY]: 'query',
}

const pathsOf = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.map(String)

  return [typeof value === 'string' ? value : '']
}

const joined = (...parts: string[]): string => `/${ parts
  .flatMap(part => part.split('/'))
  .filter(segment => Boolean(segment))
  .join('/') }`

const methodOf = (handler: object): OpenApiMethod | undefined => {
  const method = String(RequestMethod[Reflect.getMetadata(METHOD_METADATA, handler) as number]).toLowerCase()

  return METHODS.has(method) ? method as OpenApiMethod : undefined
}

/**
 * @description The `Field` classes a route takes whole as `@Body()`, `@Query()` or `@Param()`, the ones `SchemaPipe`
 * validates; an argument naming one key (`@Param('id')`) is left to the path.
 */
const inputsOf = ({ Controller, key }: RouteArgs): Inputs => {
  const args = (Reflect.getMetadata(ROUTE_ARGS_METADATA, Controller, key) ?? {}) as Record<string, RouteArg>
  const types = (Reflect.getMetadata('design:paramtypes', Controller.prototype, key) ?? []) as unknown[]

  return Object.fromEntries(Object
    .entries(args)
    .map(([name, { data, index }]) => [PLACES[Number(name.split(':')[0])], data, types[index]] as const)
    .filter(([place, data, of]) => place !== undefined && data === undefined && isSchemaClass(of))
    .map(([place, , of]) => [place, of])) as Inputs
}

const responsesOf = ({ handler, method }: ResponsesArgs): OpenApiResponses => {
  const status = (Reflect.getMetadata(HTTP_CODE_METADATA, handler) ?? (method === 'post' ? 201 : 200)) as number
  const responses = (Reflect.getMetadata(DOCS_RESPONSES_METADATA, handler) ?? []) as DocsResponseOptions[]

  if (responses.length === 0) return { [status]: { schema: {} } }

  return Object.fromEntries(responses.map(({ status: own = status, ...response }) => [own, response]))
}

/**
 * @description The versions a route answers, by its own `@Version` or else its controller's.
 */
const versionsOf = ({ Controller, handler }: VersionsArgs): Pick<DocsRoute, 'neutral' | 'versions'> => {
  const own = Reflect.getMetadata(VERSION_METADATA, handler) as Version | Version[] | undefined
  const value = own ?? Reflect.getMetadata(VERSION_METADATA, Controller) as Version | Version[] | undefined
  const all = value === undefined ? [] : [value].flat()

  return {
    neutral: all.includes(VERSION_NEUTRAL),
    versions: all.filter(version => typeof version === 'string'),
  }
}

/**
 * @description The operations of one route of a controller, one per path it answers on; none for a method that is no
 * route, a route `Docs.Exclude` leaves out or a method OpenAPI has no name for (`@All()`). A route not documented by `Docs.Response` answers its status
 * with any data. The tags are the controller's first path segment unless `Docs.Operation` gives them. Each operation
 * carries the versions of the route.
 */
export const routesOf = ({ Controller, key }: RouteArgs): DocsRoute[] => {
  const handler = Controller.prototype[key] as object
  const route = Reflect.getMetadata(PATH_METADATA, handler) as unknown

  if (route === undefined || Reflect.getMetadata(DOCS_EXCLUDE_METADATA, handler) === true) return []

  const method = methodOf(handler)

  if (method === undefined) return []

  const operation = (Reflect.getMetadata(DOCS_OPERATION_METADATA, handler) ?? {}) as DocsOperationOptions
  const inputs = inputsOf({ Controller, key })
  const responses = responsesOf({ handler, method })
  const versions = versionsOf({ Controller, handler })

  return pathsOf(Reflect.getMetadata(PATH_METADATA, Controller)).flatMap(base => pathsOf(route).map(path => {
    const [tag] = joined(base)
      .split('/')
      .filter(segment => Boolean(segment))

    return {
      ...versions,
      operation: {
        ...inputs,
        method,
        path: joined(base, path),
        responses,
        tags: tag === undefined ? undefined : [tag],
        ...operation,
      },
    }
  }))
}

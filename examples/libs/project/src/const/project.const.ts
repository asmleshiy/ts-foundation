import { randomUUID } from 'node:crypto'

import { FastifyServerOptions } from 'fastify'

export const PROJECT_CONFIG = Symbol('project-config')

export const PROJECT_TELEMETRY_CONFIG = Symbol('project-telemetry-config')

/**
 * @description The global key of the driver instrumentations, so the `--import` entry and the app's bundle share one
 * set whichever copy of this module each loads.
 */
export const PROJECT_INSTRUMENTATIONS = Symbol.for('@examples/project.instrumentations')

/**
 * @description The address the app listens on: every interface, as a container needs.
 */
export const PROJECT_HOST = '0.0.0.0'

export const PROJECT_VERSION_HEADER = 'x-api-version'

/**
 * @description The priority of the hook that sets the library's stores: once Redis is connected, before any hook that
 * may use a store.
 */
export const PROJECT_STORES_HOOK_PRIORITY = -800

/**
 * @description What the library's store keys start with, after the Redis root prefix: `<namespace>:stores:`.
 */
export const PROJECT_STORES_PREFIX = 'stores:'

/**
 * @description The Fastify server of every app: behind a trusted proxy, keeping idle connections longer than a load
 * balancer's 60 s so it never reuses a closed one, closing idle connections on shutdown, a body of 1 MB at most, and
 * each request identified by the proxy's `x-request-id` or a new UUID.
 */
export const PROJECT_FASTIFY_OPTIONS = Object.freeze({
  bodyLimit: 1_048_576,
  forceCloseConnections: 'idle',
  genReqId: () => randomUUID(),
  keepAliveTimeout: 65_000,
  requestIdHeader: 'x-request-id',
  trustProxy: true,
} satisfies FastifyServerOptions)

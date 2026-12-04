import { FastifyOtelInstrumentation } from '@fastify/otel'
import type { Instrumentation } from '@opentelemetry/instrumentation'
import { HttpInstrumentation } from '@opentelemetry/instrumentation-http'
import { IORedisInstrumentation } from '@opentelemetry/instrumentation-ioredis'
import { PgInstrumentation } from '@opentelemetry/instrumentation-pg'
import { PinoInstrumentation } from '@opentelemetry/instrumentation-pino'

import { PROJECT_INSTRUMENTATIONS } from '../const/project.const'

type InstrumentationsHolder = {
  [PROJECT_INSTRUMENTATIONS]?: Instrumentation[]
}

/**
 * @description The driver instrumentations, created and enabled on the first call and kept on `globalThis`: HTTP, the
 * Fastify routes, `ioredis`, `pg`, and `pino`, whose records get `trace_id` and `span_id`. Created before the drivers
 * are imported (the `--import` entry), they patch them; the SDK, started later, gives them its providers.
 */
export const projectInstrumentations = (): Instrumentation[] => {
  const holder = globalThis as InstrumentationsHolder

  holder[PROJECT_INSTRUMENTATIONS] ??= [
    new HttpInstrumentation(),
    new FastifyOtelInstrumentation({ registerOnInitialization: true }),
    new IORedisInstrumentation(),
    new PgInstrumentation(),
    new PinoInstrumentation(),
  ]

  return holder[PROJECT_INSTRUMENTATIONS]
}

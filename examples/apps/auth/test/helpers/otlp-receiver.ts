import type { IncomingMessage, Server } from 'node:http'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'

type OtlpAttribute = {
  key: string
  value: {
    intValue?: number | string
    stringValue?: string
  }
}

type OtlpSpan = {
  attributes?: OtlpAttribute[]
  name: string
  traceId: string
}

type OtlpTraces = {
  resourceSpans?: {
    resource?: { attributes?: OtlpAttribute[] }
    scopeSpans?: {
      scope?: { name?: string }
      spans?: OtlpSpan[]
    }[]
  }[]
}

type OtlpMetrics = {
  resourceMetrics?: {
    scopeMetrics?: {
      metrics?: { name: string }[]
    }[]
  }[]
}

export type ReceivedSpan = {
  attributes: Record<string, string>
  name: string
  scope: string
  service: string
  trace_id: string
}

const TRACES_PATH = '/v1/traces' as const
const METRICS_PATH = '/v1/metrics' as const

const attributesOf = (attributes: OtlpAttribute[] = []): Record<string, string> => Object.fromEntries(
  attributes.map(({ key, value }) => [key, String(value.stringValue ?? value.intValue ?? '')]),
)

const bodyOf = async (request: IncomingMessage): Promise<string> => {
  const chunks: Buffer[] = []

  for await (const chunk of request)
    chunks.push(chunk as Buffer)

  return Buffer.concat(chunks).toString('utf8')
}

/**
 * An OTLP/HTTP receiver of JSON (`OTEL_EXPORTER_OTLP_PROTOCOL=http/json`) on a free local port: keeps every traces
 * and metrics request it gets, answers the rest with 200 and drops them.
 */
export class OtlpReceiver {

  readonly #received = new Map<string, unknown[]>()

  #server: Server | undefined

  /**
   * Starts listening and returns the endpoint, for `OTEL_EXPORTER_OTLP_ENDPOINT`.
   */
  async listen (): Promise<string> {
    const server = createServer((request, response) => {
      void bodyOf(request).then(body => {
        const path = request.url ?? ''

        this.#received.set(path, [...this.#received.get(path) ?? [], JSON.parse(body || '{}')])
        response
          .writeHead(200, { 'content-type': 'application/json' })
          .end('{}')
      })
    })

    this.#server = server
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))

    const { port } = server.address() as AddressInfo

    return `http://127.0.0.1:${ port }`
  }

  /**
   * Every span received, flattened, with its scope's name and its resource's `service.name`.
   */
  spans (): ReceivedSpan[] {
    return (this.#received.get(TRACES_PATH) as OtlpTraces[] | undefined ?? [])
      .flatMap(({ resourceSpans = [] }) => resourceSpans)
      .flatMap(({ resource, scopeSpans = [] }) => scopeSpans.flatMap(({ scope, spans = [] }) => spans.map(span => ({
        attributes: attributesOf(span.attributes),
        name: span.name,
        scope: scope?.name ?? '',
        service: attributesOf(resource?.attributes)['service.name'] ?? '',
        trace_id: span.traceId,
      }))))
  }

  /**
   * The names of every metric received, once each.
   */
  metricNames (): string[] {
    const names = (this.#received.get(METRICS_PATH) as OtlpMetrics[] | undefined ?? [])
      .flatMap(({ resourceMetrics = [] }) => resourceMetrics)
      .flatMap(({ scopeMetrics = [] }) => scopeMetrics)
      .flatMap(({ metrics = [] }) => metrics.map(({ name }) => name))

    return [...new Set(names)]
  }

  async close (): Promise<void> {
    const server = this.#server

    this.#server = undefined

    await new Promise<void>(resolve => server ? server.close(() => resolve()) : resolve())
  }

}

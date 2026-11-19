import { Attributes, Tracer } from '@opentelemetry/api'
import { W3CTraceContextPropagator } from '@opentelemetry/core'
import {
  DataPoint,
  Histogram,
  MeterProvider,
  MetricReader,
} from '@opentelemetry/sdk-metrics'
import {
  InMemorySpanExporter,
  ReadableSpan,
  SimpleSpanProcessor,
  TracerProvider,
} from '@opentelemetry/sdk-trace'
import { Telemetry } from '@ts-foundation/core/lifecycle'

import { otelTelemetry } from '..'

export type Measurement = {
  attributes: Attributes
  value: number | undefined
}

export type Harness = {
  measured: (name: string) => Promise<Measurement[]>
  shutdown: () => Promise<void>
  spans: () => ReadableSpan[]
  telemetry: Telemetry
  tracer: Tracer
}

class CollectingReader extends MetricReader {

  protected async onForceFlush (): Promise<void> {
    return undefined
  }

  protected async onShutdown (): Promise<void> {
    return undefined
  }

}

const valueOf = ({ value }: DataPoint<number | Histogram>): number | undefined =>
  typeof value === 'number' ? value : value.sum

/**
 * @description `otelTelemetry` over an SDK tracer and meter of its own and the W3C propagator: finished spans are
 * kept in memory and metrics collected on demand, a measurement per data point (a histogram's sum).
 */
export const harnessOf = (): Harness => {
  const exporter = new InMemorySpanExporter()
  const tracerProvider = new TracerProvider({ spanProcessors: [new SimpleSpanProcessor({ exporter })] })
  const reader = new CollectingReader()
  const meterProvider = new MeterProvider({ readers: [reader] })
  const tracer = tracerProvider.getTracer('test')

  return {
    measured: async name => {
      const { resourceMetrics } = await reader.collect()
      const metric = resourceMetrics.scopeMetrics
        .flatMap(scope => scope.metrics)
        .find(({ descriptor }) => descriptor.name === name)

      return (metric?.dataPoints ?? []).map(point => ({
        attributes: point.attributes,
        value: valueOf(point as DataPoint<number | Histogram>),
      }))
    },
    shutdown: async () => {
      await tracerProvider.shutdown()
      await meterProvider.shutdown()
    },
    spans: () => exporter.getFinishedSpans(),
    telemetry: otelTelemetry({
      meter: meterProvider.getMeter('test'),
      propagator: new W3CTraceContextPropagator(),
      tracer,
    }),
    tracer,
  }
}

import { startNodeSdk } from '@opentelemetry/sdk-node'
import { TsFoundation } from '@ts-foundation/core/lifecycle'
import { otelTelemetry } from '@ts-foundation/otel'

import type { ProjectTelemetryStartArgs } from '../types/project.types'
import { projectInstrumentations } from '../utils/project-instrumentations'

type NodeSdk = ReturnType<typeof startNodeSdk>

let sdk: NodeSdk | undefined

/**
 * @description Starts the OpenTelemetry Node SDK unless `OTEL_SDK_DISABLED` is set, its exporters set by the `OTEL_*`
 * variables, the resource named by the project, and gives the library's decorators `otelTelemetry()`, one hook for
 * the global scope and every scope in `scopes`; once per process. `otelTelemetry()` takes its meter on the call, so it
 * comes after the SDK.
 */
const start = ({ scopes = [], settings, telemetry }: ProjectTelemetryStartArgs): void => {
  const { disabled } = telemetry || {}

  if (disabled || sdk) return

  const {
    env,
    project,
    version,
  } = settings

  sdk = startNodeSdk({
    instrumentations: projectInstrumentations(),
    resourceAttributes: {
      'deployment.environment.name': env,
      'service.name': project,
      'service.version': version,
    },
  })

  TsFoundation
    .scopes(scopes)
    .setTelemetry({ telemetry: otelTelemetry() })
}

/**
 * @description Flushes what the SDK holds and stops it; nothing when it never started.
 */
const shutdown = async (): Promise<void> => {
  const started = sdk

  sdk = undefined

  await started?.shutdown()
}

export interface ProjectTelemetry {
  shutdown: () => Promise<void>
  start: (args: ProjectTelemetryStartArgs) => void
}

export const ProjectTelemetry: Readonly<ProjectTelemetry> = Object.freeze({
  shutdown,
  start,
})

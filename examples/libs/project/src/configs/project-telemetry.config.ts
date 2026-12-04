import { ConfRegister } from '@packages/conf'
import { Field } from '@ts-foundation/schema'

import { PROJECT_TELEMETRY_CONFIG } from '../const/project.const'
import { ProjectTelemetryConfig } from '../types/project.types'

/**
 * @description The OpenTelemetry variables the project documents, under their standard names rather than `PROJECT_*`
 * ones: the SDK and its OTLP exporters read them from the environment themselves, so a renamed variable would not
 * reach them, and the related ones they also read (`OTEL_EXPORTER_OTLP_HEADERS`, `OTEL_SERVICE_NAME`, the per-signal
 * endpoints) keep the same prefix; collectors, the Kubernetes operator and hosted backends set these names.
 */
class ProjectTelemetryEnvConfig implements ProjectTelemetryConfig {

  /**
   * Read by the exporters, not by the project: its default is theirs, the OTLP/HTTP port of a collector on the same
   * host, listed so `envars.md` shows it.
   */
  @Field.Url({
    alias: 'OTEL_EXPORTER_OTLP_ENDPOINT',
    default: 'http://localhost:4318',
    description: 'The OTLP endpoint traces, metrics and logs are sent to, http://localhost:4318 when left out',
    example: 'http://localhost:4318',
  })
  endpoint: string

  /**
   * The specification's switch: the SDK does not start, and the library records nothing.
   */
  @Field.Boolean({
    alias: 'OTEL_SDK_DISABLED',
    default: false,
    description: 'true turns the telemetry off',
  })
  disabled: boolean

}

export const projectTelemetryConfig = ConfRegister.fromClass({
  of: ProjectTelemetryEnvConfig,
  token: PROJECT_TELEMETRY_CONFIG,
})

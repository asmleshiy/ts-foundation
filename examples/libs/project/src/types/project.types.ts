import { AppEnv } from '@examples/core'
import {
  DynamicModule,
  Type,
} from '@nestjs/common'

export type ProjectBootstrapArgs = {
  module: DynamicModule | Type
}

export type ProjectConfig = {
  env: AppEnv
  port: number
  project: string
  version: string
}

export type ProjectTelemetryConfig = {
  disabled: boolean
  endpoint: string
}

export type ProjectTelemetryStartArgs = {
  settings: ProjectConfig
  telemetry: ProjectTelemetryConfig
}

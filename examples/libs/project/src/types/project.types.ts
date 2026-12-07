import { AppEnv } from '@examples/core'
import {
  DynamicModule,
  Type,
} from '@nestjs/common'
import type { TsFoundationScope } from '@ts-foundation/core/lifecycle'

export type ProjectBootstrapArgs = {
  module: DynamicModule | Type
  scopes?: readonly TsFoundationScope[]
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
  scopes?: readonly TsFoundationScope[]
  settings: ProjectConfig
  telemetry: ProjectTelemetryConfig
}

import { AppEnv } from '@examples/core'
import { ConfRegister } from '@packages/conf'
import { Field } from '@ts-foundation/schema'

import { PROJECT_CONFIG } from '../const/project.const'
import { ProjectConfig } from '../types/project.types'

class ProjectEnvConfig implements ProjectConfig {

  @Field.String({
    alias: 'PROJECT_NAME',
    description: 'The project the process belongs to',
    example: 'some-project',
    min: 1,
  })
  project: string

  @Field.Enum({
    alias: 'PROJECT_ENV',
    description: 'The environment the process runs in',
    of: AppEnv,
  })
  env: AppEnv

  @Field.Int({
    alias: 'PROJECT_PORT',
    default: 3000,
    description: 'The HTTP port, 3000 when left out; 0 lets the system pick a free one',
    max: 65_535,
    min: 0,
  })
  port: number

  @Field.String({
    alias: 'PROJECT_VERSION',
    default: 'v0.0.0',
    description: 'The build version, set by the image build; v0.0.0 when left out',
    example: 'v1.0.0',
  })
  version: string

}

export const projectConfig = ConfRegister.fromClass({
  of: ProjectEnvConfig,
  token: PROJECT_CONFIG,
})

import { AppEnv } from '@examples/core'

import { BootstrapProject, BootstrapSettings } from '../types/bootstrap.types'

export const bootstrapProjectOf = (settings: BootstrapSettings): BootstrapProject => {
  const { env, port, project, version } = settings

  return Object.freeze({
    env,
    is_production: env === AppEnv.Prod,
    namespace: `${ project }-${ env }`,
    port,
    project,
    version,
  })
}

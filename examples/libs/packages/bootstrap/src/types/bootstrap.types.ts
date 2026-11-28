import { AppEnv } from '@examples/core'
import { INestApplicationContext } from '@nestjs/common'

/**
 * @description `namespace` is `<project>-<env>`.
 */
export type BootstrapProject = {
  readonly env: AppEnv
  readonly is_production: boolean
  readonly namespace: string
  readonly port: number
  readonly project: string
  readonly version?: string
}

/**
 * @description What the app passes in; `BootstrapProject` adds `namespace` and `is_production`.
 */
export type BootstrapSettings = Pick<
  BootstrapProject,
  | 'env'
  | 'port'
  | 'project'
  | 'version'
>

/**
 * @description `app` is the served app (`INestApplication`), or the application context of a CLI; a hook that needs
 * the HTTP server asks for `BootstrapHookArgs<INestApplication>` and belongs to the served app's modules only.
 */
export type BootstrapAppArgs<T extends INestApplicationContext = INestApplicationContext> = {
  app: T
  settings: BootstrapSettings
}

export type BootstrapHookArgs<T extends INestApplicationContext = INestApplicationContext> = {
  app: T
  project: BootstrapProject
}

export type BootstrapHook = (args: BootstrapHookArgs) => Promise<void> | void

/**
 * @description `priority` orders the hooks of one stage, lower first, 0 when left out; hooks of equal priority run in
 * the order Nest lists their providers.
 */
export type BootstrapHookOptions = {
  priority?: number
}

import { createHash } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import { AppEnv } from '@examples/core'
import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import type { BootstrapHookArgs } from '@packages/bootstrap'
import { Bootstrap } from '@packages/bootstrap'
import { Config } from '@ts-foundation/config'
import { Method } from '@ts-foundation/core/decorators'
import { Resolve } from '@ts-foundation/core/operators'

import { ENVARS_FILE } from '../const/conf.const'
import type { ConfManager, ConfService } from '../interfaces/conf.interfaces'
import { ConfEnvInfo } from '../types/conf.types'

/**
 * @description Writes `ENVARS_FILE` only in the local environment, so the committed document follows the code without a
 * process in another environment touching the file system.
 */
@Injectable()
export class ConfProvider implements ConfManager, ConfService {

  constructor (
    private readonly configService: ConfigService,
  ) {}

  @Bootstrap.OnRunning()
  @Method.TryCatch({
    logging: true,
    resolve: Resolve.asVoid,
  })
  async onRunning ({ project: { env } }: BootstrapHookArgs): Promise<void> {
    if (env !== AppEnv.Local) return

    await writeFile(join(process.cwd(), ENVARS_FILE), Config.markdown())
  }

  envInfo (): ConfEnvInfo {
    const variables = Config.variables()
    const envs = variables.map(({ key }) => key)
    const values = envs.map(key => this.configService.get<string>(key))
    const state = createHash('md5')
      .update(values.join(''))
      .digest('hex')

    return {
      envs,
      missings: variables
        .filter((variable, index) => variable.default === undefined && values[index] === undefined)
        .map(({ key }) => key),
      state,
    }
  }

  get<T> (token: symbol): T {
    return this.configService.getOrThrow<T>(token)
  }

}

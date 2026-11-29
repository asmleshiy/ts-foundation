import { AppEnv } from '@examples/core'
import { BootstrapProject } from '@packages/bootstrap'
import { LoggerOptions, stdTimeFunctions } from 'pino'

import { REDACTED_CENSOR, REDACTED_KEYS } from '../const/debug.const'
import { DebugLevel } from '../enums/debug-level.enum'

type PinoOptionsArgs = {
  level?: DebugLevel
  project: BootstrapProject
}

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/

/**
 * @description The redaction path of `key` under `parent`, in bracket form for a key that is not an identifier
 * (`x-api-key`).
 */
const pathOf = (parent: string, key: string): string => {
  if (IDENTIFIER.test(key)) return parent ? `${ parent }.${ key }` : key

  return `${ parent }["${ key }"]`
}

const PRETTY_TRANSPORT: LoggerOptions['transport'] = {
  target: 'pino-pretty',
  options: {
    colorize: true,
    ignore: 'pid,hostname,env,project,version',
    messageFormat: '[{sender}] {message}',
    messageKey: 'message',
    singleLine: true,
    translateTime: 'SYS:HH:MM:ss.l',
  },
}

/**
 * @description Pretty lines in the local environment, JSON on stdout elsewhere, each record stamped with the project,
 * its environment and version.
 */
export const pinoOptionsOf = ({ level, project: { env, project, version } }: PinoOptionsArgs): LoggerOptions => ({
  base: { env, project, version },
  formatters: {
    level: label => ({ level: label }),
  },
  level: level ?? DebugLevel.Info,
  messageKey: 'message',
  redact: {
    censor: REDACTED_CENSOR,
    paths: REDACTED_KEYS.flatMap(key => [
      pathOf('', key),
      pathOf('args', key),
      pathOf('args.*', key),
    ]),
  },
  timestamp: stdTimeFunctions.isoTime,
  transport: env === AppEnv.Local ? PRETTY_TRANSPORT : undefined,
})

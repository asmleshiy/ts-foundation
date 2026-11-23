import type { DebugService } from '@packages/debug'
import { Logger } from '@ts-foundation/core/lifecycle'

type FoundationLoggerArgs = {
  service: DebugService
}

export const foundationLoggerOf = ({ service }: FoundationLoggerArgs): Logger => ({
  log: ({ level, ...entry }) => service[level](entry),
})

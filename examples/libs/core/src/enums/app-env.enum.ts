import { Enum, ObjectValues } from '@ts-foundation/core/types'

export const AppEnv = Object.freeze({
  Local: 'local',
  Dev: 'dev',
  Prod: 'prod',
} as const satisfies Enum<string>)

export type AppEnv = ObjectValues<typeof AppEnv>

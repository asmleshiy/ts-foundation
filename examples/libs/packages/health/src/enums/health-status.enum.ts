import { Enum, ObjectValues } from '@ts-foundation/core/types'

export const HealthStatus = Object.freeze({
  Ok: 'ok',
} as const satisfies Enum<string>)

export type HealthStatus = ObjectValues<typeof HealthStatus>

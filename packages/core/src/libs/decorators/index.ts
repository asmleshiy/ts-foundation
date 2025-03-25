import { default as method } from './lib/method'

export const Method = Object.freeze({
  Single: method.Single,
  Throttle: method.Throttle,
  Retry: method.Retry,
} as const satisfies Record<Capitalize<string>, (args?: any) => unknown>)

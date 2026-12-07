import { TypeFailure } from '../../exceptions'

export type KeyMode = 'local' | 'shared'

const identities = new WeakMap<object, number>()
const symbols = new Map<symbol, number>()

let lastIdentity = 0

const identityOf = (value: object | symbol, mode: KeyMode): string => {
  if (mode === 'shared') {
    throw new TypeFailure({ message: 'A shared cache key cannot hold an argument that matches by identity' })
  }

  const known = typeof value === 'symbol' ? symbols.get(value) : identities.get(value)

  if (known !== undefined) return `@${ known }`

  lastIdentity++

  if (typeof value === 'symbol') symbols.set(value, lastIdentity)
  else identities.set(value, lastIdentity)

  return `@${ lastIdentity }`
}

const isPlainObject = (value: object): value is Record<string, unknown> => {
  const prototype: unknown = Object.getPrototypeOf(value)

  return prototype === Object.prototype || prototype === null
}

const build = (value: unknown, mode: KeyMode, seen: WeakSet<object>): string => {
  if (typeof value === 'string') return JSON.stringify(value)
  if (typeof value === 'bigint') return `${ value }n`
  if (typeof value === 'symbol' || typeof value === 'function') return identityOf(value, mode)
  if (typeof value !== 'object' || value === null) return String(value)
  if (value instanceof Date) return `Date(${ value.getTime() })`
  if (!Array.isArray(value) && !isPlainObject(value)) return identityOf(value, mode)

  if (seen.has(value)) {
    throw new TypeFailure({ message: 'A circular argument cannot be a cache key' })
  }

  seen.add(value)

  const parts = Array.isArray(value)
    ? value.map(item => build(item, mode, seen))
    : Object
      .keys(value)
      .sort()
      .map(name => `${ JSON.stringify(name) }:${ build(value[name], mode, seen) }`)

  seen.delete(value)

  return Array.isArray(value) ? `[${ parts.join(',') }]` : `{${ parts.join(',') }}`
}

/**
 * @description A cache key that keeps types: primitives by value and type, plain objects (keys sorted) and
 * arrays by value at any depth, a `Date` by its time, anything else by identity. In `shared` mode a value
 * that would match by identity throws `TypeFailure`, since its key means nothing in another process. A
 * circular plain object or array throws `TypeFailure`.
 */
export const keyOf = (value: unknown, mode: KeyMode = 'local'): string => build(value, mode, new WeakSet())

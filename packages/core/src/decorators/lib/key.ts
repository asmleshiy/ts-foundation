import { TypeFailure } from '../../exceptions'

const identities = new WeakMap<object, number>()
const symbols = new Map<symbol, number>()

let lastIdentity = 0

const identityOf = (value: object | symbol): string => {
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

/**
 * @description A cache key that keeps types: primitives by value and type, plain objects (keys sorted) and
 * arrays by value at any depth, a `Date` by its time, anything else by identity. A circular plain object or
 * array throws `TypeFailure`.
 */
export const keyOf = (value: unknown, seen: WeakSet<object> = new WeakSet()): string => {
  if (typeof value === 'string') return JSON.stringify(value)
  if (typeof value === 'bigint') return `${ value }n`
  if (typeof value === 'symbol' || typeof value === 'function') return identityOf(value)
  if (typeof value !== 'object' || value === null) return String(value)
  if (value instanceof Date) return `Date(${ value.getTime() })`
  if (!Array.isArray(value) && !isPlainObject(value)) return identityOf(value)

  if (seen.has(value)) {
    throw new TypeFailure({ message: 'A circular argument cannot be a cache key' })
  }

  seen.add(value)

  const parts = Array.isArray(value)
    ? value.map(item => keyOf(item, seen))
    : Object
      .keys(value)
      .sort()
      .map(name => `${ JSON.stringify(name) }:${ keyOf(value[name], seen) }`)

  seen.delete(value)

  return Array.isArray(value) ? `[${ parts.join(',') }]` : `{${ parts.join(',') }}`
}

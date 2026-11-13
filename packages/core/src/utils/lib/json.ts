/**
 * @description `JSON.parse` that returns `undefined` instead of throwing. The optional `factory` builds the result
 * from the parsed value; when it returns `null` or `undefined`, the parsed value is returned instead.
 *
 * @example
 *
 * ```ts
 * import { fromJson } from '@ts-foundation/core'
 *
 * fromJson('{"id":1}') // { id: 1 }
 * fromJson('{bad') // undefined
 * fromJson<User>(body, data => new User(data))
 *
 * ```
 */
export const fromJson = <
  T = unknown
> (
  value: string,
  factory?: (args: any) => T,
): T | undefined => {
  try {
    const entry = JSON.parse(value)

    return factory?.(entry) ?? entry
  }
  catch {}
}

/**
 * @description `JSON.stringify` that returns `undefined` instead of throwing, e.g. on circular structures or `BigInt`.
 *
 * @example
 *
 * ```ts
 * import { toJson } from '@ts-foundation/core'
 *
 * toJson({ id: 1 }) // '{"id":1}'
 * toJson({ n: 1n }) // undefined
 *
 * ```
 */
export const toJson = <
  T extends object
> (value: T): string | undefined => {
  try {
    return JSON.stringify(value)
  }
  catch {}
}

/**
 * @description A deep copy made with `structuredClone`: `Date`, `Map`, `Set`, `BigInt`, `undefined` fields and circular
 * references survive. Returns `undefined` when the value cannot be cloned, e.g. when it holds a function. Class
 * instances come back as plain objects without their methods.
 *
 * @example
 *
 * ```ts
 * import { deepCopy } from '@ts-foundation/core'
 *
 * const copy = deepCopy({ created: new Date(), tags: new Set(['a']) })
 * // copy.created is a Date, copy.tags is a Set
 *
 * ```
 */
export const deepCopy = <
  T extends object
> (value: T): T | undefined => {
  try {
    return structuredClone(value)
  }
  catch {}
}

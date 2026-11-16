export type Method = (this: unknown, ...args: unknown[]) => unknown

type Wrap = (method: Method) => Method

type StandardContext = {
  kind: string
  name: string | symbol
}

const isStandardContext = (value: unknown): value is StandardContext =>
  typeof value === 'object' && value !== null && 'kind' in value

const named = (method: Method, key: string | symbol): Method => Object.defineProperty(method, 'name', {
  value: typeof key === 'symbol' ? `[${ key.description ?? '' }]` : key,
})

/**
 * @description Builds a method decorator that works in both forms, legacy `(target, key, descriptor)` and
 * standard `(method, context)`; `wrap` is called once per decorated method.
 */
export const decorate = <D> (wrap: Wrap): D => {
  const decorator = (first: unknown, second: unknown, third?: unknown): unknown => {
    if (isStandardContext(second)) {
      return named(wrap(first as Method), second.name)
    }

    const descriptor = third as PropertyDescriptor

    descriptor.value = named(wrap(descriptor.value as Method), second as string | symbol)

    return descriptor
  }

  return decorator as D
}

/**
 * @description The object a call's state belongs to: the instance, or the class for a static method; a
 * call without `this` gets `detached`.
 */
export const ownerOf = (self: unknown, detached: object): object => {
  if (typeof self === 'function') return self
  if (typeof self === 'object' && self !== null) return self

  return detached
}

export const isPromiseLike = (value: unknown): value is PromiseLike<unknown> =>
  typeof value === 'object' && value !== null && 'then' in value && typeof value.then === 'function'

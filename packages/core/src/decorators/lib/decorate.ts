export type Method = (this: unknown, ...args: unknown[]) => unknown

/**
 * @description Who owns a wrapper's state: `ownerOf(self)` the state of one call's owner, `unit()` the state every
 * call shares. For a decorated method, the instance (the class for a static method, a shared object for a call
 * without `this`) and one object per method; for a wrapped function, the wrapper for both.
 */
export type Scope = {
  ownerOf: (self: unknown) => object
  unit: () => object
}

export type Wrap = (method: Method, scope: Scope) => Method

type StandardContext = {
  kind: string
  name: string | symbol
}

const isStandardContext = (value: unknown): value is StandardContext =>
  typeof value === 'object' && value !== null && 'kind' in value

const named = (method: Method, key: string | symbol): Method => Object.defineProperty(method, 'name', {
  value: typeof key === 'symbol' ? `[${ key.description ?? '' }]` : key,
})

const methodScope = (): Scope => {
  const detached = {}
  const unit = {}

  return {
    ownerOf: self => ownerOf(self, detached),
    unit: () => unit,
  }
}

/**
 * @description Builds a method decorator that works in both forms, legacy `(target, key, descriptor)` and
 * standard `(method, context)`; `wrap` is called once per decorated method.
 */
export const decorate = <D> (wrap: Wrap): D => {
  const decorator = (first: unknown, second: unknown, third?: unknown): unknown => {
    if (isStandardContext(second)) {
      return named(wrap(first as Method, methodScope()), second.name)
    }

    const descriptor = third as PropertyDescriptor

    descriptor.value = named(wrap(descriptor.value as Method, methodScope()), second as string | symbol)

    return descriptor
  }

  return decorator as D
}

/**
 * @description Builds a function wrapper from the same `wrap`: called once per wrapped function, the wrapper
 * owning all of its state and keeping the function's name.
 */
export const decorateFn = <D> (wrap: Wrap): D => {
  const wrapFn = (fn: Method): Method => {
    const holder: { wrapper?: Method } = {}
    const owner = (): object => holder.wrapper ?? holder

    holder.wrapper = named(wrap(fn, {
      ownerOf: owner,
      unit: owner,
    }), fn.name)

    return holder.wrapper
  }

  return wrapFn as D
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

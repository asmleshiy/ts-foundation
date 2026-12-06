import { contextOf, paramsWithSignal } from './abort'

export type Method = (this: unknown, ...args: unknown[]) => unknown

/**
 * @description What a call carries through the decorators stacked on it, never through its arguments. A
 * decorator passes a new context to change it.
 */
export type CallContext = {
  signal?: AbortSignal
}

export type Call = {
  context: CallContext
  params: unknown[]
  self: unknown
}

export type Invoke = (call: Call) => unknown

/**
 * @description Who owns a wrapper's state: `ownerOf(self)` the state of one call's owner, `unit()` the state every
 * call shares. For a decorated method, the instance (the class for a static method, a shared object for a call
 * without `this`) and one object per method; for a wrapped function, the wrapper for both. `name` is the
 * method's or the function's name; `functionOf(self)` the class and method name of a call (`Class.method`), the
 * function's name for a wrapped function. `async` tells whether the method or function is declared `async`, or is a
 * library wrapper of one; a function returning a promise without `async` is not.
 */
export type Scope = {
  async: boolean
  functionOf: (self: unknown) => string
  name: string
  ownerOf: (self: unknown) => object
  unit: () => object
}

export type Wrap = (method: Invoke, scope: Scope) => Invoke

/**
 * @description An object, as far as its `constructor` is concerned.
 */
type Constructed = {
  constructor?: unknown
}

/**
 * @description The wrapper of a function, once made; the holder owns its state until then.
 */
type WrapperHolder = {
  wrapper?: Method
}

type StandardContext = {
  kind: string
  name: string | symbol
}

const INVOKE: unique symbol = Symbol.for('@ts-foundation/core/invoke')

const ASYNC: unique symbol = Symbol.for('@ts-foundation/core/async')

type Wrapper = Method & {
  [ASYNC]?: boolean
  [INVOKE]?: Invoke
}

const isStandardContext = (value: unknown): value is StandardContext =>
  typeof value === 'object' && value !== null && 'kind' in value

const nameOf = (key: string | symbol): string => typeof key === 'symbol' ? `[${ key.description ?? '' }]` : key

/**
 * @description The call of `method`: a library wrapper takes the context as is; any other function gets the
 * arguments, the context's signal in place of the one they hold.
 */
const invokerOf = (method: Method): Invoke => (method as Wrapper)[INVOKE]
  ?? (call => method.apply(call.self, paramsWithSignal(call.params, call.context.signal)))

/**
 * @description Whether `method` is declared `async`, or is a library wrapper of such a method, whatever decorators
 * sit between.
 */
const isAsync = (method: Method): boolean => (method as Wrapper)[ASYNC]
  ?? Object.prototype.toString.call(method) === '[object AsyncFunction]'

/**
 * @description The function a wrapped `invoke` is called through: a call made to it builds the context from
 * its arguments. It carries `async`, for the decorators stacked above it.
 */
const wrapperOf = (invoke: Invoke, name: string, async: boolean): Method => {
  const wrapper = function (this: unknown, ...params: unknown[]): unknown {
    return invoke({
      context: contextOf(params),
      params,
      self: this,
    })
  }

  Object.defineProperty(wrapper, INVOKE, { value: invoke })
  Object.defineProperty(wrapper, ASYNC, { value: async })

  return Object.defineProperty(wrapper, 'name', { value: name })
}

/**
 * @description The class name of a call's `this`: the class for a static method, the instance's class otherwise.
 */
export const classNameOf = (self: unknown): string | undefined => {
  if (typeof self === 'function') return self.name
  if (typeof self !== 'object' || self === null) return undefined

  const { constructor } = self as Constructed

  return typeof constructor === 'function' ? constructor.name : undefined
}

/**
 * @description The class and method name of a call (`Class.method`), the method's name alone without a class.
 */
export const qualifiedName = (self: unknown, name: string): string => {
  const className = classNameOf(self)

  return className ? `${ className }.${ name }` : name
}

const methodScope = (name: string, async: boolean): Scope => {
  const detached = {}
  const unit = {}

  return {
    async,
    functionOf: self => qualifiedName(self, name),
    name,
    ownerOf: self => ownerOf(self, detached),
    unit: () => unit,
  }
}

const wrapMethod = (wrap: Wrap, method: Method, key: string | symbol): Method => {
  const name = nameOf(key)
  const async = isAsync(method)

  return wrapperOf(wrap(invokerOf(method), methodScope(name, async)), name, async)
}

/**
 * @description Builds a method decorator that works in both forms, legacy `(target, key, descriptor)` and
 * standard `(method, context)`; `wrap` is called once per decorated method.
 */
export const decorate = <D> (wrap: Wrap): D => {
  const decorator = (first: unknown, second: unknown, third?: unknown): unknown => {
    if (isStandardContext(second)) return wrapMethod(wrap, first as Method, second.name)

    const descriptor = third as PropertyDescriptor

    descriptor.value = wrapMethod(wrap, descriptor.value as Method, second as string | symbol)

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
    const holder: WrapperHolder = {}
    const owner = (): object => holder.wrapper ?? holder
    const async = isAsync(fn)

    holder.wrapper = wrapperOf(wrap(invokerOf(fn), {
      async,
      functionOf: () => fn.name,
      name: fn.name,
      ownerOf: owner,
      unit: owner,
    }), fn.name, async)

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

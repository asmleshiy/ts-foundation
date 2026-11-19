import { Method } from './decorate'

const STARTERS: unique symbol = Symbol.for('@ts-foundation/core/starters')

/**
 * @description What a starting decorator starts: the method, the object its state belongs to (the instance, the
 * class for a static method, the wrapper for `Fn`) and the `this` it is called with.
 */
export type Started = {
  method: Method
  owner: object
  self: unknown
}

type Start = (started: Started) => void

/**
 * @description A start of an instance method under legacy decorators, run per instance by `Class.AutoStart`.
 */
type Pending = (instance: object) => void

type Holder = {
  [STARTERS]?: Pending[]
}

type InitializerContext = {
  addInitializer: (initializer: (this: unknown) => void) => void
}

const STARTED = new WeakSet<object>()

const isInitializerContext = (value: unknown): value is InitializerContext =>
  typeof value === 'object' && value !== null && 'addInitializer' in value && typeof value.addInitializer === 'function'

const pend = (prototype: object, pending: Pending): void => {
  const holder = prototype as Holder

  if (!Object.hasOwn(holder, STARTERS)) holder[STARTERS] = []

  holder[STARTERS]?.push(pending)
}

const pendingOf = (instance: object): Pending[] => {
  const found: Pending[] = []

  for (let prototype: unknown = Object.getPrototypeOf(instance); prototype !== null; prototype = Object.getPrototypeOf(prototype)) {
    if (Object.hasOwn(prototype as object, STARTERS)) found.push(...(prototype as Holder)[STARTERS] ?? [])
  }

  return found
}

/**
 * @description Starts the decorated instance methods of an instance under legacy decorators, once per instance,
 * through its whole prototype chain.
 */
export const startPending = (instance: object): void => {
  if (STARTED.has(instance)) return

  STARTED.add(instance)

  pendingOf(instance).forEach(pending => pending(instance))
}

/**
 * @description A method decorator that calls `start` with the method and its owner, in both forms: a static method
 * from the class's definition; an instance method from each instance's creation with standard decorators, and
 * through `Class.AutoStart` with legacy ones. The method itself is left unchanged.
 */
export const startingDecorator = <D> (start: Start): D => {
  const decorator = (first: unknown, second: unknown, third?: unknown): unknown => {
    if (isInitializerContext(second)) {
      const method = first as Method

      second.addInitializer(function (this: unknown) {
        start({
          method,
          owner: this as object,
          self: this,
        })
      })

      return method
    }

    const descriptor = third as PropertyDescriptor
    const method = descriptor.value as Method

    if (typeof first === 'function') {
      start({
        method,
        owner: first,
        self: first,
      })
    }
    else {
      pend(first as object, instance => start({
        method,
        owner: instance,
        self: instance,
      }))
    }

    return descriptor
  }

  return decorator as D
}

/**
 * @description A function wrapper that calls `fn` unchanged, keeps its name and calls `start` with `fn` and the
 * wrapper as its owner.
 */
export const startingFn = <D> (start: Start): D => {
  const wrapFn = (fn: Method): Method => {
    const wrapper = function (this: unknown, ...params: unknown[]): unknown {
      return fn.apply(this, params)
    }

    Object.defineProperty(wrapper, 'name', { value: fn.name })

    start({
      method: fn,
      owner: wrapper,
      self: undefined,
    })

    return wrapper
  }

  return wrapFn as D
}

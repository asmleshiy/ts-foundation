import { decorate, isPromiseLike, ownerOf } from './decorate'
import { OnceDecorator } from './method.types'

type State = {
  async: boolean
  pending?: Promise<void>
}

/**
 * @description Runs the method until a call succeeds, per instance (per class for a static method); later
 * calls do nothing and return `undefined`, or a resolved promise for an async method. Concurrent calls of an
 * async method share the pending run; a throw or a rejection does not count, so the next call runs again.
 *
 * @example
 *
 * ```ts
 * class Listener {
 *
 *   @Method.Once()
 *   async init (): Promise<void> { … }
 *
 * }
 * ```
 */
export function Once (): OnceDecorator {
  return decorate(method => {
    const states = new WeakMap<object, State>()
    const detached = {}

    return function (this: unknown, ...params: unknown[]): unknown {
      const owner = ownerOf(this, detached)
      const state = states.get(owner)

      if (state?.pending) return state.pending
      if (state) return state.async ? Promise.resolve() : undefined

      const result = method.apply(this, params)

      if (!isPromiseLike(result)) {
        states.set(owner, { async: false })

        return undefined
      }

      const pending = Promise
        .resolve(result)
        .then(
          () => { states.set(owner, { async: true }) },
          (e: unknown) => {
            states.delete(owner)
            throw e
          },
        )

      states.set(owner, {
        async: true,
        pending,
      })

      return pending
    }
  })
}

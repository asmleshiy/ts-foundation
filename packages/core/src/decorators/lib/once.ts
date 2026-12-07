import { scopeOf } from '../../lifecycle/lib/scope'

import {
  abortedCall,
  followPromise,
  prepareRun,
  trackRun,
} from './abort'
import {
  decorate,
  decorateFn,
  Wrap,
} from './decorate'
import {
  OnceArgs,
  OnceDecorator,
  OnceFnDecorator,
} from './method.types'
import { isPromiseLike } from './promise'

const DECORATOR = 'Method.Once'

type State = {
  async: boolean
  pending?: Promise<void>
}

const buildOnce = (args?: OnceArgs): Wrap => {
  scopeOf(DECORATOR, args?.scope)

  return (method, scope) => {
    const states = new WeakMap<object, State>()

    return call => {
      const { signal } = call.context
      const aborted = abortedCall(signal)

      if (aborted) return aborted

      const owner = scope.ownerOf(call.self)
      const state = states.get(owner)

      if (state?.pending) return followPromise(state.pending, signal)
      if (state) return state.async ? Promise.resolve() : undefined

      const prepared = prepareRun(call.context)
      const result = method({
        ...call,
        context: prepared.context,
      })

      if (!isPromiseLike(result)) {
        trackRun(result, prepared.run)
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

      trackRun(pending, prepared.run)
      states.set(owner, {
        async: true,
        pending,
      })

      return followPromise(pending, signal)
    }
  }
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
export function Once (args?: OnceArgs): OnceDecorator {
  return decorate(buildOnce(args))
}

/**
 * @description The function form of `Method.Once`: `Fn.Once(args)(fn)` returns a wrapper of `fn`'s
 * type that owns its state.
 */
export function OnceFn (args?: OnceArgs): OnceFnDecorator {
  return decorateFn(buildOnce(args))
}

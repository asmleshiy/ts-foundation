import { OperationAbortedIssue } from '../../exceptions'
import { Checkbox } from '../../types'

import { decorate, ownerOf } from './decorate'
import {
  AsyncMethod,
  SingleArgs,
  SingleDecorator,
  TypedMethodDecorator,
} from './method.types'

/**
 * @description Runs one call of the method at a time, per instance. A call made while another runs on the
 * same instance resolves to `undefined` without running, or, with `error: true`, throws
 * `OperationAbortedIssue`.
 *
 * @example
 *
 * ```ts
 * class Sync {
 *
 *   @Method.Single()
 *   async run (): Promise<void> { … }
 *
 *   @Method.Single({ error: true })
 *   async pull (): Promise<Report> { … }
 *
 * }
 * ```
 */
export function Single (args: { error: true }): TypedMethodDecorator<AsyncMethod>
export function Single (args?: Checkbox<SingleArgs>): SingleDecorator
export function Single (args?: Checkbox<SingleArgs>): SingleDecorator | TypedMethodDecorator<AsyncMethod> {
  const { error } = args || {}

  return decorate(method => {
    const running = new WeakSet<object>()
    const detached = {}

    return async function (this: unknown, ...params: unknown[]): Promise<unknown> {
      const owner = ownerOf(this, detached)

      if (running.has(owner)) {
        if (error) throw new OperationAbortedIssue()

        return undefined
      }

      running.add(owner)

      try {
        return await method.apply(this, params)
      }
      finally {
        running.delete(owner)
      }
    }
  })
}

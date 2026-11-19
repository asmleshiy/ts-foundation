import { Fn } from './fn'
import { Method } from './method'

export type BoundDecorators = {
  Fn: typeof Fn
  Method: typeof Method
}

type Decorator = (args?: object) => unknown

/**
 * @description `decorators` with `scope` merged into the args of each; a `scope` in the args wins.
 */
const bind = <D extends object> (decorators: D, scope: object): D => {
  const bound: Record<string, Decorator> = {}

  Object.entries(decorators).forEach(([key, decorator]) => {
    bound[key] = (args?: object) => (decorator as Decorator)({
      scope,
      ...args,
    })
  })

  return Object.freeze(bound) as D
}

/**
 * @description The `Method` decorators and `Fn` wrappers bound to a scope.
 */
export const boundDecorators = (scope: object): BoundDecorators => ({
  Fn: Object.freeze({
    ...bind(Fn, scope),
    compose: Fn.compose,
  }),
  Method: bind(Method, scope),
})

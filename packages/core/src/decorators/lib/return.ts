import {
  RuntimeFailure,
  TypeFailure,
  ValidationIssue,
} from '../../exceptions'
import { scopeOf } from '../../lifecycle/lib/scope'
import { messageOf } from '../../operators/lib/caught'
import { Output } from '../../operators/lib/output'
import { isStandardSchema } from '../../utils/lib/predicates'

import { validationIssueOf } from './args'
import {
  decorate,
  decorateFn,
  Scope,
  Wrap,
} from './decorate'
import {
  ReturnArgs,
  ReturnDecorator,
  ReturnEntry,
  ReturnFnDecorator,
  ReturnWrap,
  StandardResultLike,
  StandardSchemaLike,
} from './method.types'
import { isPromiseLike } from './promise'

const DECORATOR = 'Method.Return'
const LABEL = 'return'

const isStandard = (entry: unknown): entry is StandardSchemaLike => isStandardSchema(entry)

type ReturnStep = { convert: Exclude<ReturnEntry, StandardSchemaLike<any>> } | { standard: StandardSchemaLike<any> }

/**
 * @description What `of` does, decided once when the decorator is applied: a Standard Schema, a function as well (an
 * ArkType type), validates; any other function converts.
 */
const stepOf = (entry: ReturnEntry): ReturnStep => {
  if (typeof entry !== 'function' || isStandard(entry)) return { standard: entry }

  return { convert: entry }
}

const checkArgs = ({ exception, of, wrap }: Partial<ReturnArgs<ReturnEntry, ReturnWrap>>): void => {
  if (typeof of !== 'function' && !isStandard(of)) {
    throw new TypeFailure({ message: `${ DECORATOR } takes a Standard Schema or a function as of` })
  }

  if (exception !== undefined && typeof exception !== 'function') {
    throw new TypeFailure({ message: `${ DECORATOR } takes a failure class as exception` })
  }

  if (wrap === undefined) return

  if (typeof wrap !== 'object' || wrap === null || typeof wrap.get !== 'function') {
    throw new TypeFailure({ message: `${ DECORATOR } takes { get, set? } functions as wrap` })
  }

  if (wrap.set !== undefined && typeof wrap.set !== 'function') {
    throw new TypeFailure({ message: `${ DECORATOR } takes { get, set? } functions as wrap` })
  }
}

const caughtIssue = (caught: unknown): ValidationIssue => ({
  code: 'custom',
  message: messageOf(caught),
  path: LABEL,
})

const buildReturn = <E extends ReturnEntry, W extends ReturnWrap | undefined> (args: ReturnArgs<E, W>): Wrap => {
  checkArgs(args || {})

  const {
    exception = RuntimeFailure,
    of,
    wrap,
  } = args

  scopeOf(DECORATOR, args.scope)

  const step = stepOf(of)

  const fail = (scope: Scope, issues: ValidationIssue[]): never => {
    const details = issues
      .map(({ message, path }) => `${ path }: ${ message }`)
      .join('; ')

    throw new exception({
      args: { issues },
      message: `${ scope.name } returns an invalid result: ${ details }`,
      method: scope.name,
      sender: DECORATOR,
    })
  }

  const wrapped = (scope: Scope, result: unknown, value: unknown): unknown => {
    if (!wrap) return value
    if (!wrap.set) return result

    try {
      return wrap.set(value, result)
    }
    catch (caught: unknown) {
      return fail(scope, [caughtIssue(caught)])
    }
  }

  const settle = (scope: Scope, result: unknown, validated: StandardResultLike<unknown>): unknown => {
    if (validated.issues) return fail(scope, validated.issues.map(found => validationIssueOf(LABEL, found)))

    return wrapped(scope, result, validated.value)
  }

  const check = (scope: Scope, params: unknown[], result: unknown, async: boolean): unknown => {
    if (result instanceof Output && (result.failure || result.cancel)) return result

    let value: unknown

    try {
      value = wrap ? wrap.get(result, params) : result
    }
    catch (caught: unknown) {
      return fail(scope, [caughtIssue(caught)])
    }

    if ('convert' in step) {
      let mapped: unknown

      try {
        mapped = step.convert(value, params)
      }
      catch (caught: unknown) {
        return fail(scope, [caughtIssue(caught)])
      }

      return wrapped(scope, result, mapped)
    }

    const validated = step.standard['~standard'].validate(value)

    if (!isPromiseLike(validated)) return settle(scope, result, validated)

    if (!async) {
      void Promise.resolve(validated).catch(() => undefined)

      throw new TypeFailure({ message: `${ DECORATOR } takes a Standard Schema that validates synchronously` })
    }

    return Promise
      .resolve(validated)
      .then(found => settle(scope, result, found))
  }

  return (method, scope) => call => {
    const result = method(call)

    if (!isPromiseLike(result)) return check(scope, call.params, result, false)

    return Promise
      .resolve(result)
      .then(value => check(scope, call.params, value, true))
  }
}

/**
 * @description Validates or maps the method's result as `Method.Args` does its arguments: a Standard Schema in `of`
 * validates it and gives the value it outputs; a function `(value, args) => mapped` gives its result. Every issue
 * goes into one failure: `RuntimeFailure`, a bad result being the method's fault, or the class `exception` names,
 * each issue's `path` starting at `return`; a function that throws gives an issue with its message. On a method
 * returning a promise, the awaited value is checked and a schema may validate asynchronously; on any other method,
 * such a schema throws `TypeFailure`.
 *
 * `wrap: { get, set? }` checks a value inside the result: `get` takes it out, `set` puts what `of` gives back into a
 * new result; without `set`, `of` only validates and the result is returned as it is. `Output.wrap` does so for an
 * `Output`, and an `Output` carrying a failure or a cancel is returned as it is. `of`, through `wrap` when given, must
 * give the method's result type, else the decorator does not compile.
 *
 * Below `Instance` or `HashTable`, a result is checked once and cached as mapped; below `TryCatch`, a failure is
 * reported as any other.
 *
 * @example
 *
 * ```ts
 * class Users {
 *
 *   @Method.Return({
 *     of: Schema.standard({ of: User }),
 *     wrap: Output.wrap,
 *   })
 *   async find (id: string): Out<User> { … }
 *
 * }
 * ```
 */
export function Return<const E extends ReturnEntry, const W extends ReturnWrap | undefined = undefined> (
  args: ReturnArgs<E, W>,
): ReturnDecorator<E, W> {
  return decorate(buildReturn(args))
}

/**
 * @description The function form of `Method.Return`: `Fn.Return(args)(fn)` returns a wrapper of `fn`'s type.
 */
export function ReturnFn<const E extends ReturnEntry, const W extends ReturnWrap | undefined = undefined> (
  args: ReturnArgs<E, W>,
): ReturnFnDecorator<E, W> {
  return decorateFn(buildReturn(args))
}

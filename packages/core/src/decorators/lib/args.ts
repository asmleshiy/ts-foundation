import {
  TypeFailure,
  ValidationFailure,
  ValidationIssue,
} from '../../exceptions'
import { scopeOf } from '../../lifecycle/lib/scope'
import { messageOf } from '../../operators/lib/caught'
import { isStandardSchema } from '../../utils/lib/predicates'

import {
  Call,
  decorate,
  decorateFn,
  Wrap,
} from './decorate'
import {
  ArgEntry,
  ArgsArgs,
  ArgsDecorator,
  ArgsFnDecorator,
  StandardIssueLike,
  StandardSchemaLike,
} from './method.types'
import { isPromiseLike } from './promise'

const DECORATOR = 'Method.Args'

const isStandard = (entry: unknown): entry is StandardSchemaLike => isStandardSchema(entry)

type ArgStep =
  | { convert: Exclude<ArgEntry, StandardSchemaLike<any> | undefined> }
  | { standard: StandardSchemaLike<any> }
  | undefined

/**
 * @description What an entry does, decided once when the decorator is applied: a Standard Schema, a function as well
 * (an ArkType type), validates; any other function converts.
 */
const stepOf = (entry: ArgEntry): ArgStep => {
  if (entry === undefined) return undefined
  if (typeof entry !== 'function' || isStandard(entry)) return { standard: entry }

  return { convert: entry }
}

const checkArgs = ({ exception, names, of }: Partial<ArgsArgs<readonly ArgEntry[]>>): void => {
  if (!Array.isArray(of)) throw new TypeFailure({ message: `${ DECORATOR } takes a list of entries as of` })

  of.forEach((entry: unknown) => {
    if (entry !== undefined && typeof entry !== 'function' && !isStandard(entry)) {
      throw new TypeFailure({ message: `${ DECORATOR } takes a Standard Schema, a function or undefined for each argument` })
    }
  })

  if (names !== undefined && (!Array.isArray(names) || names.some(name => typeof name !== 'string'))) {
    throw new TypeFailure({ message: `${ DECORATOR } takes a list of strings as names` })
  }

  if (exception !== undefined && typeof exception !== 'function') {
    throw new TypeFailure({ message: `${ DECORATOR } takes a failure class as exception` })
  }
}

const segmentOf = (segment: PropertyKey | { readonly key: PropertyKey }): string => {
  const key = typeof segment === 'object' ? segment.key : segment

  return typeof key === 'number' ? `[${ key }]` : `.${ String(key) }`
}

/**
 * @description A Standard Schema issue as a `ValidationIssue`, its path starting at `label`.
 */
export const validationIssueOf = (label: string, { code, message, path = [] }: StandardIssueLike): ValidationIssue => ({
  code: typeof code === 'string' ? code : 'custom',
  message,
  path: `${ label }${ path.map(segmentOf).join('') }`,
})

const buildArgs = <O extends readonly ArgEntry[]> (args: ArgsArgs<O>): Wrap => {
  checkArgs(args || {})

  const { exception = ValidationFailure, names, of } = args

  scopeOf(DECORATOR, args.scope)

  const labelOf = (index: number): string => names?.[index] ?? `[${ index }]`
  const steps = of.map(stepOf)

  const paramsOf = (call: Call, name: string): unknown[] | never => {
    const params = [...call.params]
    const issues: ValidationIssue[] = []

    steps.forEach((step, index) => {
      if (step === undefined) return

      const given = call.params[index]

      if ('convert' in step) {
        try {
          params[index] = step.convert(given, call.params)
        }
        catch (caught: unknown) {
          issues.push({
            code: 'custom',
            message: messageOf(caught),
            path: labelOf(index),
          })
        }

        return
      }

      const result = step.standard['~standard'].validate(given)

      if (isPromiseLike(result)) {
        void Promise.resolve(result).catch(() => undefined)

        throw new TypeFailure({ message: `${ DECORATOR } takes a Standard Schema that validates synchronously` })
      }

      if (result.issues) issues.push(...result.issues.map(found => validationIssueOf(labelOf(index), found)))
      else params[index] = result.value
    })

    if (issues.length) {
      throw new exception({
        args: { issues },
        message: `${ name } takes invalid arguments: ${ issues.map(({ message, path }) => `${ path }: ${ message }`).join('; ') }`,
        method: name,
        sender: DECORATOR,
      })
    }

    return params
  }

  /**
   * @description A failure of the arguments is thrown for a sync method and rejected for an async one, as the
   * method's own body would fail.
   */
  return (method, scope) => call => {
    let params: unknown[]

    try {
      params = paramsOf(call, scope.name)
    }
    catch (failure: unknown) {
      if (scope.async) return Promise.reject(failure)

      throw failure
    }

    return method({
      ...call,
      params,
    })
  }
}

/**
 * @description Maps the method's arguments before it runs, one entry of `of` per position: a Standard Schema
 * validates the argument and gives the value it outputs; a function `(value, args) => mapped` gives its result, so an
 * argument can be converted or supplied from anywhere, a request context included; `undefined` leaves the argument as
 * given, as are the arguments past `of`. Every issue of every argument goes into one failure, before the method runs:
 * `ValidationFailure`, or the class `exception` names, each issue's `path` starting with the argument's name from
 * `names` or its position (`[0]`); a function that throws gives an issue with its message. A schema validating
 * asynchronously fails with `TypeFailure`. A method declared `async` gets its failure as a rejected promise, as its
 * own body would fail; any other method throws it. Each entry must give the type of its parameter, else the decorator
 * does not compile.
 *
 * Above caching and locking decorators, `Args` lets them see the mapped arguments; under `BroadcastListener`,
 * `Interval` or `Cron`, it maps what each message or run brings.
 *
 * @example
 *
 * ```ts
 * class Users {
 *
 *   @Method.Args({
 *     exception: CreateUserFailure,
 *     names: ['body', 'tenant_id'],
 *     of: [Schema.standard({ of: CreateUser }), z.uuid()],
 *   })
 *   async create (body: CreateUser, tenant_id: string): Promise<User> { … }
 *
 * }
 * ```
 */
export function Args<const O extends readonly ArgEntry[]> (args: ArgsArgs<O>): ArgsDecorator<O> {
  return decorate(buildArgs(args))
}

/**
 * @description The function form of `Method.Args`: `Fn.Args(args)(fn)` returns a wrapper of `fn`'s type.
 */
export function ArgsFn<const O extends readonly ArgEntry[]> (args: ArgsArgs<O>): ArgsFnDecorator<O> {
  return decorateFn(buildArgs(args))
}

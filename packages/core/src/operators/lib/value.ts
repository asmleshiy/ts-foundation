import {
  ConditionFailure,
  EmptyFailure,
  Issue,
  NilResultFailure,
  OperationCanceledIssue,
} from '../../exceptions'
import { Falsy, Nil } from '../../types'
import { isNil } from '../../utils'

/**
 * @description Six guards of one argument, each returning its value or throwing an issue: `Value`'s own, with their
 * default issues, or the set `Value.or(issue)` and `Value.canceled` bind to one issue.
 */
export interface ValueGuards {

  /**
   * @description `value` when `Boolean(value)` is `false`, typed without its truthy part: `false` for a `boolean`;
   * a `number` stays `number`, as `NaN` has no literal type.
   */
  readonly falsy: <T>(value: T) => FalsyPart<T>

  /**
   * @description The first element of an array of 1+ elements, as is: a nil element is not checked.
   */
  readonly first: <T>(list: readonly T[] | Nil) => T

  /**
   * @description The last element of an array of 1+ elements, as is: a nil element is not checked.
   */
  readonly last: <T>(list: readonly T[] | Nil) => T

  /**
   * @description The array when it has 1+ elements, its type kept.
   */
  readonly nonEmpty: <T extends readonly unknown[]>(list: T | Nil) => T

  /**
   * @description `value` when it is not `null` or `undefined`.
   */
  readonly present: <T>(value: T) => NonNullable<T>

  /**
   * @description `value` when `Boolean(value)` is `true`, typed without its falsy part: `true` for a `boolean`.
   */
  readonly truthy: <T>(value: T) => Exclude<T, Falsy>
}

type FalsyPart<T> = T extends unknown
  ? number extends T ? T : T & Falsy
  : never

type IssueFactory = () => Issue

const isFilled = (list: unknown): list is readonly unknown[] => Array.isArray(list) && list.length > 0

const guards = (nil: IssueFactory, empty: IssueFactory, condition: IssueFactory): ValueGuards => Object.freeze({
  falsy: <T>(value: T): FalsyPart<T> => {
    if (Boolean(value)) {
      throw condition()
    }

    return value as FalsyPart<T>
  },
  first: <T>(list: readonly T[] | Nil): T => {
    if (!isFilled(list)) {
      throw empty()
    }

    return list[0] as T
  },
  last: <T>(list: readonly T[] | Nil): T => {
    if (!isFilled(list)) {
      throw empty()
    }

    return list[list.length - 1] as T
  },
  nonEmpty: <T extends readonly unknown[]>(list: T | Nil): T => {
    if (!isFilled(list)) {
      throw empty()
    }

    return list
  },
  present: <T>(value: T): NonNullable<T> => {
    if (isNil(value)) {
      throw nil()
    }

    return value as NonNullable<T>
  },
  truthy: <T>(value: T): Exclude<T, Falsy> => {
    if (!Boolean(value)) {
      throw condition()
    }

    return value as Exclude<T, Falsy>
  },
})

const DEFAULTS = guards(
  () => new NilResultFailure(),
  () => new EmptyFailure(),
  () => new ConditionFailure(),
)

/**
 * @description Guards for promise chains: each takes one value and returns it, or throws an issue. Left as they are,
 * they throw their default issue; `Value.or(issue)` gives the same guards throwing another one, and `Value.canceled`
 * ends a chain with nothing to do as a cancel, which `TryCatch` and `Resolve.canceledOrThrowError` keep quiet.
 *
 * @example
 *
 * ```ts
 * import { NotFoundFailure, Value } from '@ts-foundation/core'
 *
 * const user = await repository
 *   .findOne(id)
 *   .then(Value.or(() => new NotFoundFailure({ message: 'user not found' })).present)
 *
 * const rows = await query().then(Value.canceled.nonEmpty)
 * const head = Value.first(rows)
 *
 * ```
 */
export abstract class Value {

  /**
   * @description `value`, or `NilResultFailure` when it is `null` or `undefined`.
   */
  static readonly present: ValueGuards['present'] = DEFAULTS.present

  /**
   * @description The array, or `EmptyFailure` when it is empty, `null`, `undefined` or not an array.
   */
  static readonly nonEmpty: ValueGuards['nonEmpty'] = DEFAULTS.nonEmpty

  /**
   * @description The first element, or `EmptyFailure` when the array is empty, `null`, `undefined` or not an array.
   */
  static readonly first: ValueGuards['first'] = DEFAULTS.first

  /**
   * @description The last element, or `EmptyFailure` when the array is empty, `null`, `undefined` or not an array.
   */
  static readonly last: ValueGuards['last'] = DEFAULTS.last

  /**
   * @description `value`, or `ConditionFailure` when it is falsy; `'false'` and `'0'` are truthy.
   */
  static readonly truthy: ValueGuards['truthy'] = DEFAULTS.truthy

  /**
   * @description `value`, or `ConditionFailure` when it is truthy; `'false'`, `'0'` and an invalid `Date` are truthy.
   */
  static readonly falsy: ValueGuards['falsy'] = DEFAULTS.falsy

  /**
   * @description The six guards throwing `OperationCanceledIssue`: a chain with nothing to do ends as a cancel.
   */
  static readonly canceled: ValueGuards = guards(
    () => new OperationCanceledIssue(),
    () => new OperationCanceledIssue(),
    () => new OperationCanceledIssue(),
  )

  /**
   * @description The six guards throwing `issue()` instead of their defaults; `issue` is called only on failure.
   *
   * @example
   *
   * ```ts
   * await repository
   *   .exists({ where: { event_id } })
   *   .then(Value.or(() => new ConflictFailure()).falsy)
   *
   * ```
   */
  static or (issue: () => Issue): ValueGuards {
    return guards(issue, issue, issue)
  }

  /**
   * @description `value`, or an empty object when it is `undefined`.
   */
  static asPartial = <T extends object>(value?: T): Partial<T> => value ?? {}

}

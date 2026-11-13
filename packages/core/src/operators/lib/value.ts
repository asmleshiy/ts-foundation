import {
  ConditionFailure,
  EmptyArrayFailure,
  NilResultFailure,
  OperationCanceledIssue,
} from '../../exceptions'
import { Nil } from '../../types'
import { isNil, isTrue } from '../../utils'

/**
 * @description Guards that return a value or throw the matching issue.
 *
 * @example
 *
 * ```ts
 * import { Value } from '@ts-foundation/core'
 *
 * const user = Value.orThrowNilResult(await repository.findOne(id)) // User, or NilResultFailure
 * const first = Value.firstOrThrowEmptyArray(rows) // Row, or EmptyArrayFailure / NilResultFailure
 *
 * ```
 */
export abstract class Value {

  /**
   * @description `value`, or `NilResultFailure` when it is `null` or `undefined`.
   */
  static orThrowNilResult = <T>(value: T): NonNullable<T> | never => {
    if (isNil(value)) {
      throw new NilResultFailure()
    }

    return value as NonNullable<T>
  }

  /**
   * @description Nothing, or `NilResultFailure` when `value` is `null` or `undefined`.
   */
  static voidOrThrowNilResult = <T>(value: T): void | never => {
    if (isNil(value)) {
      throw new NilResultFailure()
    }
  }

  /**
   * @description `true` when `isTrue(value)`, otherwise `ConditionFailure`.
   */
  static trueOrThrowCondition = <T = object | boolean | string | number>(value: T): true | never => {
    if (!isTrue(value)) {
      throw new ConditionFailure()
    }

    return true
  }

  /**
   * @description `false` when `isTrue(value)` is false, otherwise `ConditionFailure`.
   */
  static falseOrThrowCondition = <T = object | boolean | string | number>(value: T): false | never => {
    if (isTrue(value)) {
      throw new ConditionFailure()
    }

    return false
  }

  /**
   * @description The array, or `EmptyArrayFailure` when it is empty.
   */
  static orThrowEmptyArray = <T extends readonly unknown[]>(value: T): T | never => {
    if (!Array.isArray(value) || !value.length) {
      throw new EmptyArrayFailure()
    }

    return value
  }

  /**
   * @description The first element; `EmptyArrayFailure` for an empty array, `NilResultFailure` when the first
   * element is `null` or `undefined`.
   */
  static firstOrThrowEmptyArray = <T>(value: readonly T[]): NonNullable<T> | never => {
    if (!Array.isArray(value) || !value.length) {
      throw new EmptyArrayFailure()
    }

    return Value.orThrowNilResult(value[0])
  }

  /**
   * @description The last element; `EmptyArrayFailure` for an empty array, `NilResultFailure` when the last
   * element is `null` or `undefined`.
   */
  static lastOrThrowEmptyArray = <T>(value: readonly T[]): NonNullable<T> | never => {
    if (!Array.isArray(value) || !value.length) {
      throw new EmptyArrayFailure()
    }

    return Value.orThrowNilResult(value[value.length - 1])
  }

  /**
   * @description `value`, or `OperationCanceledIssue` when it is `null` or `undefined`.
   */
  static notNilOrThrowCanceled = <T>(value: T): NonNullable<T> | never => {
    if (isNil(value)) {
      throw new OperationCanceledIssue()
    }

    return value as NonNullable<T>
  }

  /**
   * @description The array, or `OperationCanceledIssue` when it is missing or empty.
   */
  static arrayNotEmptyOrThrowCanceled = <T extends readonly unknown[]>(value: T | Nil): T | never => {
    if (isNil(value) || !value.length) {
      throw new OperationCanceledIssue()
    }

    return value
  }

  /**
   * @description `false` when `isTrue(value)` is false, otherwise `OperationCanceledIssue`.
   */
  static falseOrThrowCanceled = <T = object | boolean | string | number>(value: T): false | never => {
    if (isTrue(value)) {
      throw new OperationCanceledIssue()
    }

    return false
  }

  /**
   * @description `true` when `isTrue(value)`, otherwise `OperationCanceledIssue`.
   */
  static trueOrThrowCanceled = <T = object | boolean | string | number>(value: T): true | never => {
    if (!isTrue(value)) {
      throw new OperationCanceledIssue()
    }

    return true
  }

  /**
   * @description `value`, or an empty object when it is `undefined`.
   */
  static asPartial = <T extends object>(value?: T): Partial<T> => value ?? {}

}

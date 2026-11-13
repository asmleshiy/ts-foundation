import {
  ConditionFailure,
  EmptyArrayFailure,
  NilResultFailure,
  OperationCanceledIssue,
} from '../../exceptions'
import {
  isNil,
  isNilOrEmpty,
  isTrue,
} from '../../utils'

export abstract class Value {

  static orThrowNilResult = <T> (value: T): T | never => {
    if (isNil(value)) {
      throw new NilResultFailure()
    }

    return value
  }

  static voidOrThrowNilResult = <T> (value: T): void | never => {
    if (isNil(value)) {
      throw new NilResultFailure()
    }
  }

  static trueOrThrowCondition = <T = object | boolean | string | number> (value: T): true | never => {
    if (!isTrue(value)) {
      throw new ConditionFailure()
    }

    return true
  }

  static falseOrThrowCondition = <T = object | boolean | string | number> (value: T): false | never => {
    if (isTrue(value)) {
      throw new ConditionFailure()
    }

    return false
  }

  static orThrowEmptyArray = <T> (value: readonly T[]): T[] | never => {
    if (!Array.isArray(value) || !value.length) {
      throw new EmptyArrayFailure()
    }

    return value
  }

  static firstOrThrowEmptyArray = <T> (value: readonly T[]): T | never => {
    if (!Array.isArray(value) || !value.length) {
      throw new NilResultFailure()
    }
    const [first] = value

    if (isNil(first)) {
      throw new NilResultFailure()
    }

    return first
  }

  static lastOrThrowEmptyArray = <T> (value: readonly T[]): T | never => {
    if (!Array.isArray(value) || !value.length) {
      throw new NilResultFailure()
    }
    const last = value[value.length - 1]

    if (isNil(last)) {
      throw new EmptyArrayFailure()
    }

    return last
  }

  static notNilOrThrowCanceled = <T> (value: T): T | never => {
    if (isNil(value)) {
      throw new OperationCanceledIssue()
    }
    return value
  }

  static arrayNotEmptyOrThrowCanceled = <T> (value: T[]): T[] | never => {
    if (isNilOrEmpty(value)) {
      throw new OperationCanceledIssue()
    }
    return value
  }

  static falseOrThrowCanceled = <T = object | boolean | string | number> (value: T): false | never => {
    if (isTrue(value)) {
      throw new OperationCanceledIssue()
    }

    return false
  }

  static trueOrThrowCanceled = <T = object | boolean | string | number> (value: T): false | never => {
    if (!isTrue(value)) {
      throw new OperationCanceledIssue()
    }

    return false
  }

  static asPartial = <T extends object> (value?: T): Partial<T> => value ?? {}

}

import { TypeFailure } from '../../exceptions'

import { ErrorClass, ErrorFilter } from './method.types'

type UncheckedFilter = {
  if?: unknown
  where?: unknown
  where_not?: unknown
}

const isClassList = (value: unknown): boolean => Array.isArray(value)
  && value.every(Class => typeof Class === 'function')

const isBadClassList = (classes: unknown): boolean => classes !== undefined && !isClassList(classes)

const isOneOf = (classes: readonly ErrorClass[], e: unknown): boolean => classes.some(Class => e instanceof Class)

/**
 * @description Throws `TypeFailure` unless `filter` sets at most one of `where`, `where_not` (arrays of classes) and
 * `if` (a function); `label` names the decorator, or its option, in the message.
 */
export const checkErrorFilter = (label: string, filter: object): void => {
  const { if: predicate, where, where_not } = filter as UncheckedFilter

  if ([where, where_not, predicate].filter(one => one !== undefined).length > 1) {
    throw new TypeFailure({ message: `${ label } takes one of where, where_not and if` })
  }

  if (isBadClassList(where) || isBadClassList(where_not)) {
    throw new TypeFailure({ message: `${ label } takes an array of classes as where and where_not` })
  }

  if (predicate !== undefined && typeof predicate !== 'function') {
    throw new TypeFailure({ message: `${ label } takes a function as if` })
  }
}

/**
 * @description `e` passes `filter`: an instance of a `where` class, of no `where_not` class, or accepted by `if`;
 * every error when none is set or its list is empty.
 */
export const matchesErrorFilter = ({ if: predicate, where, where_not }: ErrorFilter, e: unknown): boolean => {
  if (where?.length) return isOneOf(where, e)
  if (where_not?.length) return !isOneOf(where_not, e)
  if (predicate) return predicate(e)

  return true
}

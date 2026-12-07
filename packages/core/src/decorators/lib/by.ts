import { TypeFailure } from '../../exceptions'

type By = (...params: never[]) => unknown

/**
 * @description Throws `TypeFailure` unless `by` is missing or a function.
 */
export const checkBy = (decorator: string, by: unknown): void => {
  if (by !== undefined && typeof by !== 'function') {
    throw new TypeFailure({ message: `${ decorator } takes a function as by` })
  }
}

/**
 * @description The group of a call: `by`'s value for the arguments as the caller passed them, `undefined` without
 * `by`. A value that is not a string throws `TypeFailure`; an error `by` throws propagates.
 */
export const groupOf = (decorator: string, by: By | undefined, params: unknown[]): string | undefined => {
  if (!by) return undefined

  const value = (by as (...params: unknown[]) => unknown)(...params)

  if (typeof value !== 'string') {
    throw new TypeFailure({ message: `${ decorator } takes a by returning a string` })
  }

  return value
}

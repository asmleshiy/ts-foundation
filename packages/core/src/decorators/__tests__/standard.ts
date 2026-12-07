import { StandardIssueLike, StandardSchemaLike } from '../lib/method.types'

/**
 * @description A Standard Schema whose validate gives what `validate` returns.
 */
export const standardOf = <T> (
  validate: (value: unknown) => T | { issues: StandardIssueLike[] },
): StandardSchemaLike<T> => ({
  '~standard': {
    validate: value => {
      const result = validate(value)

      return typeof result === 'object' && result !== null && 'issues' in result ? result : { value: result }
    },
    vendor: 'test',
    version: 1,
  },
})

/**
 * @description A Standard Schema that validates asynchronously, giving the value as it is.
 */
export const asyncStandardOf = <T> (): StandardSchemaLike<T> => ({
  '~standard': {
    validate: async value => ({ value: value as T }),
    vendor: 'test',
    version: 1,
  },
})

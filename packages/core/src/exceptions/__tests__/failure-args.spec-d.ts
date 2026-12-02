import { describe, expectTypeOf, it } from 'vitest'

import {
  FailureInstance,
  NotFoundFailure,
  ValidationArgs,
  ValidationFailure,
  ValidationIssue,
} from '..'

type LookupArgs = {
  id: string
}

class ImportFailure extends ValidationFailure<ValidationArgs & { row: number }> {}

describe('the args of a failure', () => {

  it('should be an object unless typed', () => {
    expectTypeOf(new NotFoundFailure().args).toEqualTypeOf<object | undefined>()
    expectTypeOf(new FailureInstance({ code: '10.1', http_status: 402, message: 'Payment declined' }).args)
      .toEqualTypeOf<object | undefined>()
  })

  it('should take the type given', () => {
    expectTypeOf(new NotFoundFailure<LookupArgs>({ args: { id: 'a' } }).args).toEqualTypeOf<LookupArgs | undefined>()

    // @ts-expect-error id is a string
    new NotFoundFailure<LookupArgs>({ args: { id: 1 } })
  })

  it('should hold the issues of a ValidationFailure, a subclass adding to them', () => {
    expectTypeOf(new ValidationFailure().args).toEqualTypeOf<ValidationArgs | undefined>()
    expectTypeOf(new ValidationFailure().issues).toEqualTypeOf<ValidationIssue[]>()
    expectTypeOf(new ImportFailure({
      args: {
        issues: [],
        row: 3,
      },
    }).args?.row).toEqualTypeOf<number | undefined>()

    // @ts-expect-error the args of a ValidationFailure hold its issues
    new ValidationFailure({ args: { id: 'a' } })
  })

})

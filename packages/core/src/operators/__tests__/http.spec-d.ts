import { describe, expectTypeOf, it } from 'vitest'

import { Http } from '..'
import { Failure, Issue } from '../../exceptions'

describe(Http.name, () => {

  it('should accept anything caught and return an issue', () => {
    expectTypeOf(Http.fromError).parameter(0).toBeUnknown()
    expectTypeOf(Http.fromError).returns.toEqualTypeOf<Issue>()
    expectTypeOf(Http.throwFailure).parameter(0).toBeUnknown()
  })

  it('should give a transformer a failure or nothing', () => {
    expectTypeOf(Http.issueOf).returns.toEqualTypeOf<Failure | undefined>()
  })

})

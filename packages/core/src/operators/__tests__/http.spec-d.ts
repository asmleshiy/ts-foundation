import { describe, expectTypeOf, it } from 'vitest'

import { Http, SimpleResponse } from '..'
import { Failure } from '../../exceptions'

declare const response: SimpleResponse<string | null>

describe(Http.name, () => {

  it('should drop null and undefined after the nil check', () => {
    expectTypeOf(Http.responseDataOrThrowNilResult(response)).toEqualTypeOf<string>()
  })

  it('should accept anything caught and return a failure', () => {
    expectTypeOf(Http.fromError).parameter(0).toBeUnknown()
    expectTypeOf(Http.fromError).returns.toEqualTypeOf<Failure>()
    expectTypeOf(Http.throwFailure).parameter(0).toBeUnknown()
  })

})

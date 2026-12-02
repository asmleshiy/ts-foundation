import { describe, expectTypeOf, it } from 'vitest'

import {
  Out,
  Output,
  Resolve,
} from '..'
import { Failure, Issue } from '../../exceptions'

describe(Output.name, () => {

  it('should hold a result of any type', () => {
    expectTypeOf(Output.from(5)).toEqualTypeOf<Output<number>>()
  })

  it('should hold the Failure class, with its stack and cause', () => {
    expectTypeOf<Output<number>['failure']>().toEqualTypeOf<Failure | undefined>()
    expectTypeOf<NonNullable<Output<number>['failure']>['stack']>().toEqualTypeOf<string | undefined>()
  })

  it('should accept anything caught', () => {
    expectTypeOf(Output.fromError).parameter(0).toBeUnknown()
    expectTypeOf(Output.fromErrorAsync).returns.toEqualTypeOf<Out<undefined>>()
  })

})

describe(Resolve.name, () => {

  it('should accept anything caught and return an issue', () => {
    expectTypeOf(Resolve.toIssue).parameter(0).toBeUnknown()
    expectTypeOf(Resolve.toIssue).returns.toEqualTypeOf<Issue>()
    expectTypeOf(Resolve.throwIssue).returns.toBeNever()
    expectTypeOf(Resolve.canceledOrThrow).parameter(0).toBeUnknown()
  })

})

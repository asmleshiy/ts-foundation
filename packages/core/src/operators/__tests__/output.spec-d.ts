import { describe, expectTypeOf, it } from 'vitest'

import {
  Out,
  Output,
  Resolve,
} from '..'
import {
  ConflictFailure,
  Failure,
  Issue,
  OperationCanceledIssue,
} from '../../exceptions'

type User = {
  id: number
}

declare const user: User | undefined

describe(Output.name, () => {

  it('should hold a result of any type', () => {
    expectTypeOf(Output.from(5)).toEqualTypeOf<Output<number>>()
  })

  it('should hold the Failure class, with its stack and cause', () => {
    expectTypeOf<Output<number>['failure']>().toEqualTypeOf<Failure | undefined>()
    expectTypeOf<NonNullable<Output<number>['failure']>['stack']>().toEqualTypeOf<string | undefined>()
  })

  it('should accept anything caught and fit any output', () => {
    expectTypeOf(Output.fromError).parameter(0).toBeUnknown()
    expectTypeOf(Output.fromError).returns.toEqualTypeOf<Output<never>>()
    expectTypeOf(Output.failure).returns.toEqualTypeOf<Output<never>>()
    expectTypeOf(Output.canceled).returns.toEqualTypeOf<Output<never>>()
  })

  it('should close a chain of Out<T> with fromError', () => {
    const load = (find: () => Promise<User>): Out<User> => find()
      .then(Output.from)
      .catch(Output.fromError)

    expectTypeOf(load).returns.toEqualTypeOf<Out<User>>()
  })

  it('should keep an empty output out of Output<T>', () => {
    // @ts-expect-error an empty output holds undefined, not a User
    const sut: Output<User> = Output.empty()

    expectTypeOf(Output.empty()).toEqualTypeOf<Output<undefined>>()
    expectTypeOf(sut).toEqualTypeOf<Output<User>>()
  })

  it('should give the result as T', () => {
    expectTypeOf(Output.resultOrThrowFailure<User>).returns.toEqualTypeOf<User>()
  })

  it('should build an output holding a result, a failure, both or a cancel', () => {
    expectTypeOf(new Output({
      failure: new ConflictFailure(),
      result: user,
    })).toEqualTypeOf<Output<User | undefined>>()
    expectTypeOf(new Output<User>({ failure: new ConflictFailure() })).toEqualTypeOf<Output<User>>()
    expectTypeOf(new Output<User>({ cancel: new OperationCanceledIssue() })).toEqualTypeOf<Output<User>>()
  })

  it('should refuse an output holding nothing', () => {
    // @ts-expect-error neither a result nor a failure
    expectTypeOf(new Output<User>({})).toBeObject()

    // @ts-expect-error undefined is not a User
    expectTypeOf(new Output<User>({ result: undefined })).toBeObject()

    // @ts-expect-error a cancel holds no result
    expectTypeOf(new Output<User>({ cancel: new OperationCanceledIssue(), result: { id: 1 } })).toBeObject()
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

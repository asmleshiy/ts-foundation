import {
  afterEach,
  describe,
  expect,
  it,
} from 'vitest'

import { TsFoundation } from '..'
import { ConnectionFailure, IssueTransformer, TypeFailure } from '../../exceptions'
import { Http } from '../../operators'

const connection: IssueTransformer = () => new ConnectionFailure()

describe('TsFoundation.setTransformers', () => {

  afterEach(() => {
    TsFoundation.reset()
  })

  describe('when nothing is set', () => {

    it('should give the global scope no transformer', () => {
      expect(TsFoundation.reset().transformers).toEqual([])
    })

  })

  describe('when set on the global scope', () => {

    it('should give it the transformers in order', () => {
      // When:
      const sut = TsFoundation.setTransformers({ transformers: [Http.issueOf, connection] })

      // Then:
      expect(sut.transformers).toEqual([Http.issueOf, connection])
    })

    it('should keep a frozen copy', () => {
      // Given:
      const transformers: IssueTransformer[] = [Http.issueOf]

      // When:
      const sut = TsFoundation.setTransformers({ transformers })

      transformers.push(connection)

      // Then:
      expect(sut.transformers).toEqual([Http.issueOf])
      expect(Object.isFrozen(sut.transformers)).toBe(true)
    })

    it('should give them to a new scope without its own', () => {
      // Given:
      TsFoundation.setTransformers({ transformers: [Http.issueOf] })

      // When:
      const sut = TsFoundation.newScope({ name: 'billing' })

      // Then:
      expect(sut.transformers).toEqual([Http.issueOf])
    })

  })

  describe('when a new scope sets its own', () => {

    it('should use them instead of the global scope\'s', () => {
      // Given:
      TsFoundation.setTransformers({ transformers: [Http.issueOf] })

      // When:
      const sut = TsFoundation
        .newScope({ name: 'billing' })
        .setTransformers({ transformers: [connection] })

      // Then:
      expect(sut.transformers).toEqual([connection])
    })

    it('should use none for an empty list', () => {
      // Given:
      TsFoundation.setTransformers({ transformers: [Http.issueOf] })

      // When:
      const sut = TsFoundation
        .newScope({ name: 'billing' })
        .setTransformers({ transformers: [] })

      // Then:
      expect(sut.transformers).toEqual([])
    })

    it('should go back to the global scope\'s for undefined', () => {
      // Given:
      TsFoundation.setTransformers({ transformers: [Http.issueOf] })

      const scope = TsFoundation
        .newScope({ name: 'billing' })
        .setTransformers({ transformers: [connection] })

      // When:
      const sut = scope.setTransformers({ transformers: undefined })

      // Then:
      expect(sut.transformers).toEqual([Http.issueOf])
    })

  })

  describe('when reset', () => {

    it('should remove them', () => {
      // Given:
      TsFoundation.setTransformers({ transformers: [Http.issueOf] })

      // When:
      const sut = TsFoundation.reset()

      // Then:
      expect(sut.transformers).toEqual([])
    })

  })

  describe('when the transformers are invalid', () => {

    /**
     * Values the types reject at compile time, passed past the types to check the runtime guard.
     */
    it.each<[string, unknown]>([
      ['a function', Http.issueOf],
      ['an array holding a value that is not a function', ['Http.issueOf']],
      ['null', null],
    ])('should throw TypeFailure for %s', (_name, transformers) => {
      expect(() => Reflect.apply(TsFoundation.setTransformers, undefined, [{ transformers }])).toThrow(TypeFailure)
    })

  })

})

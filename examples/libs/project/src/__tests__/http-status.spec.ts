import { faker } from '@faker-js/faker'
import {
  ConflictFailure,
  ConnectionFailure,
  IssueInstance,
  NotFoundFailure,
  OperationThrottledIssue,
  UpstreamUnavailableFailure,
  ValidationFailure,
} from '@ts-foundation/core/exceptions'
import type { Issue } from '@ts-foundation/core/exceptions'
import { describe, expect, it } from 'vitest'

import { httpStatusOf, isServerIssue } from '../utils/http-status'

describe(httpStatusOf.name, () => {

  describe('when the issue has an error status', () => {

    it.each<[string, Issue, number]>([
      ['a ValidationFailure', new ValidationFailure({ args: { issues: [] } }), 400],
      ['a NotFoundFailure', new NotFoundFailure(), 404],
      ['a ConflictFailure', new ConflictFailure(), 409],
      ['an OperationThrottledIssue', new OperationThrottledIssue(), 429],
      ['a ConnectionFailure', new ConnectionFailure(), 503],
      ['an UpstreamUnavailableFailure', new UpstreamUnavailableFailure(), 503],
    ])('should give %s its own status', (_name, issue, status) => {
      expect(httpStatusOf(issue)).toBe(status)
    })

  })

  describe('when the issue has no error status', () => {

    it.each<[string, number | undefined]>([
      ['none', undefined],
      ['a success status', 200],
      ['a status above 599', 600],
    ])('should give 500 for %s', (_name, http_status) => {
      // Given:
      const issue = new IssueInstance({
        http_status,
        message: faker.lorem.sentence(),
      })

      // Then:
      expect(httpStatusOf(issue)).toBe(500)
    })

  })

})

describe(isServerIssue.name, () => {

  it.each<[string, unknown, boolean]>([
    ['a ConnectionFailure answering 503', new ConnectionFailure(), true],
    ['an issue without a status', new IssueInstance(), true],
    ['a NotFoundFailure answering 404', new NotFoundFailure(), false],
    ['an OperationThrottledIssue answering 429', new OperationThrottledIssue(), false],
    ['an error outside the library', new Error(faker.lorem.sentence()), false],
  ])('should tell %s', (_name, e, expected) => {
    expect(isServerIssue(e)).toBe(expected)
  })

})

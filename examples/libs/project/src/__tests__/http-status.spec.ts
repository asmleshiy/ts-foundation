import { faker } from '@faker-js/faker'
import {
  ConnectionFailure,
  DatabaseUniqueFailure,
  Http404NotFoundFailure,
  Http429TooManyRequestsFailure,
  Http503ServiceUnavailableFailure,
  IssueInstance,
  NotFoundFailure,
  ValidationFailure,
} from '@ts-foundation/core/exceptions'
import type { Issue } from '@ts-foundation/core/exceptions'
import { describe, expect, it } from 'vitest'

import { httpStatusOf, isServerIssue } from '../utils/http-status'

describe(httpStatusOf.name, () => {

  describe('when a rule matches the issue', () => {

    it.each<[string, Issue, number]>([
      ['a ValidationFailure', new ValidationFailure({ args: { issues: [] } }), 400],
      ['a NotFoundFailure', new NotFoundFailure(), 404],
      ['a DatabaseUniqueFailure', new DatabaseUniqueFailure(), 409],
      ['a ConnectionFailure', new ConnectionFailure(), 503],
    ])('should give %s the rule\'s status', (_name, issue, status) => {
      expect(httpStatusOf(issue)).toBe(status)
    })

  })

  describe('when no rule matches the issue', () => {

    it.each<[string, Issue, number]>([
      ['an Http404NotFoundFailure', new Http404NotFoundFailure(), 404],
      ['an Http429TooManyRequestsFailure', new Http429TooManyRequestsFailure(), 429],
      ['an Http503ServiceUnavailableFailure', new Http503ServiceUnavailableFailure(), 503],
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
    ['an Http429TooManyRequestsFailure', new Http429TooManyRequestsFailure(), false],
    ['an error outside the library', new Error(faker.lorem.sentence()), false],
  ])('should tell %s', (_name, e, expected) => {
    expect(isServerIssue(e)).toBe(expected)
  })

})

import { faker } from '@faker-js/faker'
import {
  describe,
  expect,
  it,
} from 'vitest'

import {
  markReported,
  NotFoundFailure,
  RejectIssue,
} from '..'

describe(markReported.name, () => {

  describe('when an issue is new', () => {

    it('should not be reported', () => {
      expect(new RejectIssue()).toHaveProperty('reported', false)
    })

  })

  describe('when an issue is marked', () => {

    it('should be reported', () => {
      // Given:
      const sut = new NotFoundFailure({ message: faker.lorem.sentence() })

      // When:
      markReported(sut)

      // Then:
      expect(sut.reported).toBe(true)
    })

    it('should leave other issues unreported', () => {
      // Given:
      const sut = new RejectIssue()

      // When:
      markReported(new RejectIssue())

      // Then:
      expect(sut.reported).toBe(false)
    })

    it('should keep the mark off its own fields and its JSON', () => {
      // Given:
      const sut = new NotFoundFailure({ args: { id: faker.string.uuid() } })

      // When:
      markReported(sut)

      // Then:
      expect(Object.keys(sut)).not.toContain('reported')
      expect(JSON.parse(JSON.stringify(sut))).not.toHaveProperty('reported')
    })

  })

})

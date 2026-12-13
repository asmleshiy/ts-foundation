import { faker } from '@faker-js/faker'
import {
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest'

import { debugEntryOf } from '../utils/debug-entry'

describe(debugEntryOf, () => {

  let message: string
  let sender: string
  let context: string
  let stack: string

  beforeEach(() => {
    message = faker.lorem.sentence()
    sender = faker.lorem.word()
    context = faker.lorem.word()
    stack = `Error: ${ message }\n    at someFunction (some-file.ts:1:1)`
  })

  describe('happy path', () => {

    it('should take a string first argument as the message', () => {
      // When:
      const sut = debugEntryOf({ head: message, sender })

      // Then:
      expect(sut).toEqual(expect.objectContaining({ message, sender }))
    })

    it('should put the fields after a message into args', () => {
      // Given:
      const fields = { page: 2, queue: faker.lorem.word() }

      // When:
      const sut = debugEntryOf({ head: message, params: [fields, context], sender })

      // Then:
      expect(sut).toEqual(expect.objectContaining({ args: fields, message, sender: context }))
    })

    it('should take an error\'s message and stack', () => {
      // Given:
      const error = new Error(message)
      const fields = { id: faker.string.uuid() }

      // When:
      const sut = debugEntryOf({ head: error, params: [fields], sender })

      // Then:
      expect(sut).toEqual(expect.objectContaining({ args: fields, message, stack: error.stack }))
    })

    it('should keep a record\'s own fields as its fields', () => {
      // Given:
      const record = {
        code: '2.4',
        message,
        method: faker.lorem.word(),
        sender: faker.lorem.word(),
        span_id: faker.string.hexadecimal({ length: 16 }),
        stack,
        trace_id: faker.string.hexadecimal({ length: 32 }),
      }

      // When:
      const sut = debugEntryOf({ head: record, sender })

      // Then:
      expect(sut).toEqual({ ...record, args: undefined })
    })

    it('should put a record\'s args and its other keys into args as written', () => {
      // Given:
      const record = {
        args: { user_id: faker.string.uuid() },
        message,
        requestId: faker.string.uuid(),
      }

      // When:
      const sut = debugEntryOf({ head: record, sender })

      // Then:
      expect(sut.args).toEqual({ requestId: record.requestId, user_id: record.args.user_id })
    })

    it('should keep a stack Nest gives among the other arguments', () => {
      // When:
      const sut = debugEntryOf({ head: message, params: [stack, context], sender })

      // Then:
      expect(sut).toEqual(expect.objectContaining({ sender: context, stack }))
    })

    it('should keep the stack of an error among the other arguments', () => {
      // Given:
      const error = new Error(faker.lorem.sentence())

      // When:
      const sut = debugEntryOf({ head: message, params: [error, context], sender })

      // Then:
      expect(sut).toEqual(expect.objectContaining({ message, stack: error.stack }))
    })

  })

  describe('edge cases', () => {

    it('should let a string first argument win over a message among the fields', () => {
      // When:
      const sut = debugEntryOf({ head: message, params: [{ message: faker.lorem.sentence() }], sender })

      // Then:
      expect(sut.message).toBe(message)
    })

    it('should let a record\'s args win over another key of the same name', () => {
      // Given:
      const id = faker.string.uuid()

      // When:
      const sut = debugEntryOf({ head: { args: { id }, id: faker.string.uuid(), message }, sender })

      // Then:
      expect(sut.args).toEqual({ id })
    })

    it('should drop the keys of the library\'s report that a record does not write', () => {
      // Given:
      const record = {
        cause: new Error(faker.lorem.sentence()),
        level: 'error',
        message,
        name: 'RuntimeFailure',
        scope: faker.lorem.word(),
      }

      // When:
      const sut = debugEntryOf({ head: record, sender })

      // Then:
      expect(sut.args).toBeUndefined()
    })

    it('should let a record\'s sender win over Nest\'s context', () => {
      // Given:
      const own = faker.lorem.word()

      // When:
      const sut = debugEntryOf({ head: { message, sender: own }, params: [undefined, context], sender })

      // Then:
      expect(sut.sender).toBe(own)
    })

    it('should fall back to the given sender without a record\'s sender or a context', () => {
      // When:
      const sut = debugEntryOf({ head: message, params: [stack], sender })

      // Then:
      expect(sut.sender).toBe(sender)
    })

    it('should leave args out when nothing is in it', () => {
      // When:
      const sut = debugEntryOf({ head: message, params: [{}, { skipped: undefined }], sender })

      // Then:
      expect(sut.args).toBeUndefined()
    })

    it('should write an empty message for a record without one', () => {
      // When:
      const sut = debugEntryOf({ head: { code: '2.4' }, sender })

      // Then:
      expect(sut.message).toBe('')
    })

    it('should give a record it gave unchanged', () => {
      // Given:
      const entry = debugEntryOf({
        head: new Error(message),
        params: [{ id: faker.string.uuid(), method: faker.lorem.word() }, context],
        sender,
      })

      // When:
      const sut = debugEntryOf({ head: entry, sender: faker.lorem.word() })

      // Then:
      expect(sut).toEqual(entry)
    })

  })

})

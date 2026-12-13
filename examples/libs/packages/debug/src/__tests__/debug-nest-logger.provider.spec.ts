import { faker } from '@faker-js/faker'
import {
  beforeEach,
  describe,
  expect,
  it,
  Mock,
  vi,
} from 'vitest'

import { DebugEntry, DebugService } from '..'
import { DebugNestLoggerProvider } from '../providers/debug-nest-logger.provider'

type Write = Mock<(entry: DebugEntry) => void>

describe(DebugNestLoggerProvider, () => {

  let sut: DebugNestLoggerProvider

  let service: Record<keyof DebugService, Write>
  let message: string
  let sender: string

  beforeEach(() => {
    service = {
      debug: vi.fn(),
      error: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
    }
    message = faker.lorem.sentence()
    sender = faker.lorem.word()
    sut = new DebugNestLoggerProvider({ service })
  })

  describe('happy path', () => {

    it.each<[keyof DebugNestLoggerProvider & string, keyof DebugService]>([
      ['debug', 'debug'],
      ['error', 'error'],
      ['fatal', 'error'],
      ['log', 'info'],
      ['verbose', 'debug'],
      ['warn', 'warn'],
    ])('should write Nest\'s %s at %s', (nestLevel, level) => {
      // When:
      sut[nestLevel](message, sender)

      // Then:
      expect(service[level]).toHaveBeenCalledWith(expect.objectContaining({ message, sender }))
    })

    it('should keep the stack Nest gives an error', () => {
      // Given:
      const stack = `Error: ${ message }\n    at someFunction (some-file.ts:1:1)`

      // When:
      sut.error(message, stack, sender)

      // Then:
      expect(service.error).toHaveBeenCalledWith(expect.objectContaining({ sender, stack }))
    })

    it('should keep the fields of a message given as an object', () => {
      // Given:
      const args = { some: faker.lorem.word() }

      // When:
      sut.log({ args, code: 'SOME_CODE', message }, sender)

      // Then:
      expect(service.info).toHaveBeenCalledWith(expect.objectContaining({
        args,
        code: 'SOME_CODE',
        message,
        sender,
      }))
    })

    it('should put the fields a Logger call gives after its message into args', () => {
      // Given:
      const fields = { queue: faker.lorem.word() }

      // When:
      sut.warn(message, fields, sender)

      // Then:
      expect(service.warn).toHaveBeenCalledWith(expect.objectContaining({ args: fields, message, sender }))
    })

    it('should keep the message and stack of an error a Logger call gives', () => {
      // Given:
      const error = new Error(message)

      // When:
      sut.error(error, undefined, sender)

      // Then:
      expect(service.error).toHaveBeenCalledWith(expect.objectContaining({ message, sender, stack: error.stack }))
    })

  })

  describe('edge cases', () => {

    it('should name Nest the sender without a context', () => {
      // When:
      sut.log(message)

      // Then:
      expect(service.info).toHaveBeenCalledWith(expect.objectContaining({ sender: 'Nest' }))
    })

    it('should not take a stack for the sender', () => {
      // Given:
      const stack = `Error: ${ message }\n    at someFunction (some-file.ts:1:1)`

      // When:
      sut.error(message, stack)

      // Then:
      expect(service.error).toHaveBeenCalledWith(expect.objectContaining({ sender: 'Nest', stack }))
    })

    it('should write an empty message for an object without one', () => {
      // When:
      sut.log({ code: 'SOME_CODE' }, sender)

      // Then:
      expect(service.info).toHaveBeenCalledWith(expect.objectContaining({ message: '' }))
    })

  })

})

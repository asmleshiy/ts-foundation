import { faker } from '@faker-js/faker'
import { DebugEntry, DebugService } from '@packages/debug'
import { LogLevel } from '@ts-foundation/core/lifecycle'
import {
  beforeEach,
  describe,
  expect,
  it,
  Mock,
  vi,
} from 'vitest'

import { foundationLoggerOf } from '../utils/foundation-logger'

type Write = Mock<(entry: DebugEntry) => void>

describe(foundationLoggerOf.name, () => {

  let service: Record<keyof DebugService, Write>
  let message: string

  beforeEach(() => {
    service = {
      debug: vi.fn(),
      error: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
    }
    message = faker.lorem.sentence()
  })

  describe('when the library reports', () => {

    it.each<LogLevel>(['debug', 'error', 'info', 'warn'])('should write a %s report at its level, without the level', level => {
      // When:
      foundationLoggerOf({ service }).log({
        level,
        message,
        method: 'someMethod',
        name: 'some-name',
        scope: 'global',
        sender: 'SomeSender',
      })

      // Then:
      expect(service[level]).toHaveBeenCalledWith({
        message,
        method: 'someMethod',
        name: 'some-name',
        scope: 'global',
        sender: 'SomeSender',
      })
    })

  })

})

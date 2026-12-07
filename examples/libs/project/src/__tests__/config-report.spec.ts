import { describe, expect, it } from 'vitest'

import { configReportOf } from '../utils/config-report'

describe(configReportOf.name, () => {

  describe('when given the issues', () => {

    it('should list one variable per line, the messages aligned', () => {
      // When:
      const report = configReportOf({
        issues: [
          { code: 'required', message: 'Required', path: 'PROJECT_NAME' },
          { code: 'invalid_value', message: 'Invalid option', path: 'DEBUG_LOG_LEVEL' },
        ],
      })

      // Then:
      expect(report).toBe([
        'Invalid configuration:',
        '  PROJECT_NAME     Required',
        '  DEBUG_LOG_LEVEL  Invalid option',
      ].join('\n'))
    })

    it('should list a single issue', () => {
      // Then:
      expect(configReportOf({ issues: [{ code: 'required', message: 'Required', path: 'PROJECT_ENV' }] })).toBe([
        'Invalid configuration:',
        '  PROJECT_ENV  Required',
      ].join('\n'))
    })

  })

})

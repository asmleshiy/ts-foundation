import { describe, expect, it } from 'vitest'

import { TypeFailure } from '../../exceptions'
import {
  nextMatch,
  parseCron,
  zoneOf,
} from '../lib/cron-expression'

const DECORATOR = 'Method.Cron'

const NEW_YORK = 'America/New_York'

const KYIV = 'Europe/Kyiv'

/**
 * The next match of `at` in `zone` after the instant `after`, as an ISO string.
 */
const next = (at: string, zone: string, after: string): string => new Date(nextMatch({
  after: Date.parse(after),
  expression: parseCron(DECORATOR, at),
  zone,
})).toISOString()

/**
 * The values a parsed field matches.
 */
const valuesOf = (flags: readonly boolean[]): number[] => flags.flatMap((flag, value) => flag ? [value] : [])

describe(parseCron.name, () => {

  describe('happy path', () => {

    it.each([
      ['*', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23]],
      ['9', [9]],
      ['9-11', [9, 10, 11]],
      ['*/6', [0, 6, 12, 18]],
      ['8-20/4', [8, 12, 16, 20]],
      ['1,5-6,*/12', [0, 1, 5, 6, 12]],
    ])('should read the hour field %s', (field, hours) => {
      expect(valuesOf(parseCron(DECORATOR, `0 ${ field } * * *`).hours)).toEqual(hours)
    })

    it.each([
      ['MON-FRI', [1, 2, 3, 4, 5]],
      ['sun,Sat', [0, 6]],
      ['7', [0]],
      ['5-7', [0, 5, 6]],
    ])('should read the day of week %s, 7 as Sunday', (field, weekdays) => {
      expect(valuesOf(parseCron(DECORATOR, `0 0 * * ${ field }`).weekdays)).toEqual(weekdays)
    })

    it('should read months by name in any case', () => {
      expect(valuesOf(parseCron(DECORATOR, '0 0 1 jan,Jul-SEP *').months)).toEqual([1, 7, 8, 9])
    })

    it('should take fields separated by any spaces', () => {
      expect(valuesOf(parseCron(DECORATOR, '  15\t9   * * *  ').minutes)).toEqual([15])
    })

  })

  describe('edge cases', () => {

    it.each([
      ['* * * * *', true, true],
      ['0 0 */1 * 0-7', true, true],
      ['0 0 1-31 * MON', true, false],
      ['0 0 */2 * *', false, true],
      ['0 0 1 * MON', false, false],
    ])('should judge %s by the values it matches', (at, dayAny, weekdayAny) => {
      // When:
      const expression = parseCron(DECORATOR, at)

      // Then:
      expect(expression.day_any).toBe(dayAny)
      expect(expression.weekday_any).toBe(weekdayAny)
    })

    it.each([
      '0 0 29 2 *',
      '0 0 30 2 MON',
      '0 0 31 1,4 *',
    ])('should take %s, which some date matches', at => {
      expect(() => parseCron(DECORATOR, at)).not.toThrow()
    })

  })

  describe('error paths', () => {

    it.each([
      ['a number', 5],
      ['an empty string', ''],
      ['four fields', '* * * *'],
      ['six fields', '0 * * * * *'],
      ['an alias', '@daily'],
      ['a minute out of range', '60 * * * *'],
      ['an hour out of range', '* 24 * * *'],
      ['a day of month 0', '* * 0 * *'],
      ['a month 13', '* * * 13 *'],
      ['a day of week 8', '* * * * 8'],
      ['an unknown name', '* * * FOO *'],
      ['a step on a value', '5/2 * * * *'],
      ['a step of 0', '*/0 * * * *'],
      ['a reversed range', '10-5 * * * *'],
      ['an empty list entry', '1,,2 * * * *'],
      ['L', '0 0 L * *'],
      ['#', '0 0 * * 1#2'],
      ['?', '0 0 ? * *'],
      ['30 February', '0 0 30 2 *'],
      ['31 in 30-day months', '0 0 31 4,6,9,11 *'],
    ])('should throw TypeFailure for %s', (_, at) => {
      expect(() => parseCron(DECORATOR, at)).toThrow(TypeFailure)
    })

  })

})

describe(zoneOf.name, () => {

  it('should take a zone the runtime knows', () => {
    expect(zoneOf(DECORATOR, KYIV)).toBe(KYIV)
  })

  it('should give the process\'s zone without one', () => {
    expect(zoneOf(DECORATOR, undefined)).toBe(new Intl.DateTimeFormat().resolvedOptions().timeZone)
  })

  it.each([
    ['an unknown zone', 'Mars/Olympus'],
    ['an empty string', ''],
    ['a number', 3],
  ])('should throw TypeFailure for %s', (_, tz) => {
    expect(() => zoneOf(DECORATOR, tz)).toThrow(TypeFailure)
  })

})

describe(nextMatch.name, () => {

  describe('happy path', () => {

    it.each([
      ['every minute', '* * * * *', '2026-12-01T10:15:30.000Z', '2026-12-01T10:16:00.000Z'],
      ['later the same day', '0 9,17 * * *', '2026-12-01T10:00:00.000Z', '2026-12-01T17:00:00.000Z'],
      ['the next day', '0 9 * * *', '2026-12-01T10:00:00.000Z', '2026-12-02T09:00:00.000Z'],
      ['past a weekend', '0 9 * * MON-FRI', '2026-12-04T09:00:00.000Z', '2026-12-07T09:00:00.000Z'],
      ['past a year end', '0 0 1 1 *', '2026-12-31T23:59:00.000Z', '2027-01-01T00:00:00.000Z'],
      ['the next 29 February', '0 0 29 2 *', '2026-03-01T00:00:00.000Z', '2028-02-29T00:00:00.000Z'],
    ])('should find %s', (_, at, after, found) => {
      expect(next(at, 'UTC', after)).toBe(found)
    })

    it('should find a match strictly after the instant given', () => {
      expect(next('0 9 * * *', 'UTC', '2026-12-01T09:00:00.000Z')).toBe('2026-12-02T09:00:00.000Z')
    })

    it('should read the wall clock in the zone', () => {
      expect(next('0 9 * * *', KYIV, '2026-12-01T00:00:00.000Z')).toBe('2026-12-01T07:00:00.000Z')
    })

  })

  describe('edge cases', () => {

    describe('when day of month and day of week are both restricted', () => {

      it('should match a day either matches', () => {
        // Thursday 3 December matches */2, before Monday 7 December
        expect(next('0 0 */2 * MON', 'UTC', '2026-12-01T12:00:00.000Z')).toBe('2026-12-03T00:00:00.000Z')
      })

      it('should match a weekday outside the listed days', () => {
        expect(next('0 0 1 * MON', 'UTC', '2026-12-01T12:00:00.000Z')).toBe('2026-12-07T00:00:00.000Z')
      })

    })

    describe('when one of them matches every day', () => {

      it('should let the other decide', () => {
        expect(next('0 0 * * MON', 'UTC', '2026-12-01T12:00:00.000Z')).toBe('2026-12-07T00:00:00.000Z')
      })

    })

    describe('when a daylight-saving change skips the time', () => {

      it.each([
        [NEW_YORK, '30 2 * * *', '2026-03-07T12:00:00.000Z', '2026-03-08T07:00:00.000Z'],
        [KYIV, '30 3 * * *', '2026-03-28T12:00:00.000Z', '2026-03-29T01:00:00.000Z'],
      ])('should run in %s at the first instant after the gap', (zone, at, after, found) => {
        expect(next(at, zone, after)).toBe(found)
      })

      it('should run several skipped times once', () => {
        // Given: 03:00, 03:15, 03:30 and 03:45 do not occur on 29 March in Kyiv
        const first = next('*/15 3 * * *', KYIV, '2026-03-28T22:00:00.000Z')

        // When:
        const second = next('*/15 3 * * *', KYIV, first)

        // Then:
        expect(first).toBe('2026-03-29T01:00:00.000Z')
        expect(second).toBe('2026-03-30T00:00:00.000Z')
      })

      it('should come back to the time the day after', () => {
        expect(next('30 2 * * *', NEW_YORK, '2026-03-08T07:00:00.000Z')).toBe('2026-03-09T06:30:00.000Z')
      })

    })

    describe('when a daylight-saving change repeats the time', () => {

      it.each([
        [NEW_YORK, '30 1 * * *', '2026-10-31T12:00:00.000Z', '2026-11-01T05:30:00.000Z', '2026-11-02T06:30:00.000Z'],
        [KYIV, '30 3 * * *', '2026-10-24T12:00:00.000Z', '2026-10-25T00:30:00.000Z', '2026-10-26T01:30:00.000Z'],
      ])('should run in %s at the first occurrence only', (zone, at, after, first, then) => {
        // When:
        const found = next(at, zone, after)

        // Then:
        expect(found).toBe(first)
        expect(next(at, zone, found)).toBe(then)
      })

      it('should run an hourly expression once in the repeated hour', () => {
        // Given: 01:00 occurs at 05:00Z and again at 06:00Z on 1 November in New York
        const first = next('0 * * * *', NEW_YORK, '2026-11-01T04:30:00.000Z')

        // When:
        const second = next('0 * * * *', NEW_YORK, first)

        // Then:
        expect(first).toBe('2026-11-01T05:00:00.000Z')
        expect(second).toBe('2026-11-01T07:00:00.000Z')
      })

    })

  })

})

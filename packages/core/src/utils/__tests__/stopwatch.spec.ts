import { faker } from '@faker-js/faker'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import { Stopwatch } from '..'

const ESCAPE = '\u001B['

describe(Stopwatch.name, () => {

  let sut: Stopwatch

  let label: string
  let tty: boolean

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['performance'] })
    sut = new Stopwatch()
    label = faker.lorem.word()
    tty = process.stdout.isTTY
  })

  afterEach(() => {
    process.stdout.isTTY = tty
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  describe('lap', () => {

    it('should record the time since the start, then since the previous lap', () => {
      // Given:
      vi.advanceTimersByTime(100)
      sut.lap(label)
      vi.advanceTimersByTime(250)

      // When:
      sut.lap('save')

      // Then:
      expect(sut.laps).toEqual([
        {
          index: 0,
          label,
          ms: 100,
        },
        {
          index: 1,
          label: 'save',
          ms: 250,
        },
      ])
    })

    it('should keep the label key, undefined, when no label is given', () => {
      // When:
      sut.lap()

      // Then:
      const [lap] = sut.laps

      expect(Object.keys(lap ?? {})).toContain('label')
      expect(lap?.label).toBeUndefined()
    })

    it('should return the stopwatch', () => {
      expect(sut.lap(label)).toBe(sut)
    })

  })

  describe('lap_ms', () => {

    it('should return the time since the last lap', () => {
      // Given:
      vi.advanceTimersByTime(100)
      sut.lap(label)

      // When:
      vi.advanceTimersByTime(40)

      // Then:
      expect(sut.lap_ms).toBe(40)
    })

    it('should return the time since the start before any lap', () => {
      // When:
      vi.advanceTimersByTime(70)

      // Then:
      expect(sut.lap_ms).toBe(70)
    })

  })

  describe('total_ms', () => {

    it('should include the lap in progress', () => {
      // Given:
      vi.advanceTimersByTime(100)
      sut.lap(label)

      // When:
      vi.advanceTimersByTime(30)

      // Then:
      expect(sut.total_ms).toBe(130)
    })

    it('should equal the sum of the laps right after a lap', () => {
      // Given:
      vi.advanceTimersByTime(100)
      sut.lap(label)
      vi.advanceTimersByTime(250)

      // When:
      sut.lap(label)

      // Then:
      expect(sut.total_ms).toBe(sut.laps.reduce((sum, { ms }) => sum + ms, 0))
    })

  })

  describe('laps', () => {

    it('should return a frozen array of frozen laps', () => {
      // Given:
      sut.lap(label)

      // When:
      const laps = sut.laps

      // Then:
      expect(Object.isFrozen(laps)).toBe(true)
      expect(Object.isFrozen(laps[0])).toBe(true)
    })

    it('should return a new array on each read', () => {
      // Given:
      sut.lap(label)

      // Then:
      expect(sut.laps).not.toBe(sut.laps)
    })

  })

  describe('summary', () => {

    it('should return the laps and the total, frozen', () => {
      // Given:
      vi.advanceTimersByTime(100)
      sut.lap(label)
      vi.advanceTimersByTime(20)

      // When:
      const summary = sut.summary()

      // Then:
      expect(summary).toEqual({
        laps: [
          {
            index: 0,
            label,
            ms: 100,
          },
        ],
        total_ms: 120,
      })
      expect(Object.isFrozen(summary)).toBe(true)
    })

  })

  describe('reset', () => {

    it('should drop the laps and restart the clock', () => {
      // Given:
      vi.advanceTimersByTime(100)
      sut.lap(label)

      // When:
      sut.reset()
      vi.advanceTimersByTime(30)
      sut.lap(label)

      // Then:
      expect(sut.laps).toEqual([
        {
          index: 0,
          label,
          ms: 30,
        },
      ])
      expect(sut.total_ms).toBe(30)
    })

    it('should return the stopwatch', () => {
      expect(sut.reset()).toBe(sut)
    })

  })

  describe('beautify', () => {

    describe('without colours', () => {

      it('should return the laps as an aligned table with the total', () => {
        // Given:
        vi.advanceTimersByTime(1_200)
        sut.lap('fetch')
        vi.advanceTimersByTime(300)
        sut.lap('save')

        // Then:
        expect(sut.beautify({ colors: false })).toBe([
          '#  Label       ms     %',
          '0  fetch  1200.00  80.0',
          '1  save    300.00  20.0',
          '   total  1500.00',
        ].join('\n'))
      })

      it('should show a dash for a lap without a label', () => {
        // Given:
        vi.advanceTimersByTime(10)
        sut.lap()

        // Then:
        expect(sut.beautify({ colors: false })).toBe([
          '#  Label     ms      %',
          '0  —      10.00  100.0',
          '   total  10.00',
        ].join('\n'))
      })

      it('should return the header and the total only without laps', () => {
        expect(sut.beautify({ colors: false })).toBe([
          '#  Label    ms  %',
          '   total  0.00',
        ].join('\n'))
      })

      it('should show a share of 0 when the total is 0', () => {
        // Given:
        sut.lap(label)

        // Then:
        expect(sut.beautify({ colors: false }).split('\n')[1]).toMatch(/ 0\.0$/)
      })

    })

    describe('with colours', () => {

      it('should colour the longest lap, the header, the total and a missing label', () => {
        // Given:
        vi.advanceTimersByTime(1_200)
        sut.lap()
        vi.advanceTimersByTime(300)
        sut.lap('save')

        // When:
        const table = sut.beautify({ colors: true })

        // Then:
        expect(table).toContain(`${ ESCAPE }2m#${ ESCAPE }0m`)
        expect(table).toContain(`${ ESCAPE }2m—${ ESCAPE }0m`)
        expect(table).toContain(`${ ESCAPE }33m1200.00${ ESCAPE }0m`)
        expect(table).toContain(`${ ESCAPE }1mtotal${ ESCAPE }0m`)
      })

      it('should colour no lap as the longest when there is one lap', () => {
        // Given:
        vi.advanceTimersByTime(100)
        sut.lap(label)

        // Then:
        expect(sut.beautify({ colors: true })).not.toContain(`${ ESCAPE }33m`)
      })

      it('should end no line with padding', () => {
        // Given:
        sut.lap('save')

        // Then:
        expect(sut.beautify({ colors: true }).split('\n').at(-1))
          .toBe(`   ${ ESCAPE }1mtotal${ ESCAPE }0m  ${ ESCAPE }1m0.00${ ESCAPE }0m`)
      })

    })

    describe('colours by default', () => {

      it.each([
        ['NO_COLOR is set', '1', '1', true, false],
        ['FORCE_COLOR is set', undefined, '1', false, true],
        ['FORCE_COLOR is 0', undefined, '0', true, false],
        ['the output is a TTY', undefined, undefined, true, true],
        ['the output is no TTY', undefined, undefined, false, false],
      ])('should follow the environment when %s', (_, no_color, force_color, is_tty, expected) => {
        // Given:
        vi.stubEnv('NO_COLOR', no_color)
        vi.stubEnv('FORCE_COLOR', force_color)
        process.stdout.isTTY = is_tty

        // Then:
        expect(sut.beautify().includes(ESCAPE)).toBe(expected)
      })

      it('should colour nothing where there is no process', () => {
        // Given:
        vi.stubGlobal('process', undefined)

        // When:
        const table = sut.beautify()

        vi.unstubAllGlobals()

        // Then:
        expect(table.includes(ESCAPE)).toBe(false)
      })

    })

  })

})

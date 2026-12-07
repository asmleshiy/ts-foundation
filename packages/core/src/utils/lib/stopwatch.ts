/**
 * @description One lap of a `Stopwatch`.
 */
export type StopwatchLap = {

  /** The lap's position, from 0. */
  index: number

  /** The lap's name; `undefined` when `lap()` got none. */
  label: string | undefined

  /** The lap's duration, in milliseconds, not rounded. */
  ms: number
}

/**
 * @description The laps of a `Stopwatch` and its total, read at one moment.
 */
export type StopwatchSummary = {

  /** The laps, in order. */
  laps: readonly StopwatchLap[]

  /** The time since the start or the last `reset()`, in milliseconds, the lap in progress included. */
  total_ms: number
}

/**
 * @description The options of `Stopwatch.beautify`.
 */
export type StopwatchBeautifyArgs = {

  /** ANSI colours in the table; by `NO_COLOR`, `FORCE_COLOR` and `process.stdout.isTTY` when left out. */
  colors?: boolean
}

type ProcessLike = {
  env?: Record<string, string | undefined>
  stdout?: { isTTY?: boolean }
}

type Cell = {
  style: string | undefined
  text: string
}

const ANSI = Object.freeze({
  Bold: '\u001B[1m',
  Dim: '\u001B[2m',
  Reset: '\u001B[0m',
  Yellow: '\u001B[33m',
} as const)

const ALIGN_END: readonly boolean[] = Object.freeze([true, false, true, true])

const NO_LABEL = '—'

const SEPARATOR = '  '

const colorsByDefault = (): boolean => {
  const { process } = globalThis as { process?: ProcessLike }
  const { env, stdout } = process || {}

  if (env?.NO_COLOR) return false
  if (env?.FORCE_COLOR !== undefined) return env.FORCE_COLOR !== '0'

  return stdout?.isTTY === true
}

const paint = (text: string, style: string | undefined, colors: boolean): string => colors && style && text
  ? `${ style }${ text }${ ANSI.Reset }`
  : text

/**
 * @description A lap timer on `performance.now()`: `new Stopwatch()` starts the clock, `lap(label)` records the time
 * since the previous lap and starts the next one. The laps and the total come back as data (`laps`, `summary()`) or
 * as a table for a terminal (`beautify()`). It logs nothing and holds no timer. Its state is private, so a
 * `Stopwatch` logged as is shows `{}`: a log takes `summary()`.
 *
 * @example
 *
 * ```ts
 * import { Stopwatch } from '@ts-foundation/core'
 *
 * const stopwatch = new Stopwatch()
 *
 * await fetchReport()
 * stopwatch.lap('fetch')
 *
 * await saveReport()
 * stopwatch.lap('save')
 *
 * logger.info('report saved', stopwatch.summary())
 * console.log(stopwatch.beautify())
 *
 * ```
 */
export class Stopwatch {

  readonly #laps: StopwatchLap[] = []

  #started_at: number = performance.now()
  #lap_started_at: number = this.#started_at

  /**
   * @description The laps in order, as a new frozen array of frozen laps.
   */
  get laps (): readonly StopwatchLap[] {
    return Object.freeze([...this.#laps])
  }

  /**
   * @description The time of the lap in progress, since the last `lap()`, the start or the last `reset()`, in
   * milliseconds.
   */
  get lap_ms (): number {
    return performance.now() - this.#lap_started_at
  }

  /**
   * @description The time since the start or the last `reset()`, in milliseconds, the lap in progress included.
   * Right after a `lap()`, the sum of `laps`, up to floating-point rounding.
   */
  get total_ms (): number {
    return performance.now() - this.#started_at
  }

  /**
   * @description Record the lap in progress, named `label`, and start the next one at the same moment.
   *
   * @example
   *
   * ```ts
   * stopwatch.lap('fetch')
   *
   * ```
   */
  lap (label?: string): this {
    const now = performance.now()

    this.#laps.push(Object.freeze({
      index: this.#laps.length,
      label,
      ms: now - this.#lap_started_at,
    }))

    this.#lap_started_at = now

    return this
  }

  /**
   * @description The laps and the total as a frozen object, ready for a log entry.
   *
   * @example
   *
   * ```ts
   * const { laps, total_ms } = stopwatch.summary()
   *
   * ```
   */
  summary (): StopwatchSummary {
    return Object.freeze({
      laps: this.laps,
      total_ms: this.total_ms,
    })
  }

  /**
   * @description The laps as an aligned table for a terminal: `#`, label, `ms` and `%` of the total, then a `total`
   * row; numbers with fixed decimals, the same text in every locale. Coloured with ANSI codes when `colors` is
   * `true`; left out, unless `NO_COLOR` is set, when `FORCE_COLOR` is set and not `0` or the standard output is a
   * TTY. Prints nothing.
   *
   * @example
   *
   * ```ts
   * console.log(stopwatch.beautify())
   * // #  Label       ms     %
   * // 0  fetch  1234.57  82.2
   * // 1  save    268.10  17.8
   * //    total  1502.67
   *
   * ```
   */
  beautify (args?: StopwatchBeautifyArgs): string {
    const { colors = colorsByDefault() } = args || {}
    const laps = this.#laps
    const total_ms = this.total_ms

    const longest = laps.length > 1
      ? laps.reduce((max, lap) => lap.ms > max.ms ? lap : max)
      : undefined

    const rows: Cell[][] = [
      ['#', 'Label', 'ms', '%'].map(text => ({
        style: ANSI.Dim,
        text,
      })),
      ...laps.map(lap => [
        {
          style: undefined,
          text: String(lap.index),
        },
        {
          style: lap.label === undefined ? ANSI.Dim : undefined,
          text: lap.label ?? NO_LABEL,
        },
        {
          style: lap === longest ? ANSI.Yellow : undefined,
          text: lap.ms.toFixed(2),
        },
        {
          style: undefined,
          text: (total_ms > 0 ? lap.ms / total_ms * 100 : 0).toFixed(1),
        },
      ]),
      ['', 'total', total_ms.toFixed(2), ''].map(text => ({
        style: ANSI.Bold,
        text,
      })),
    ]

    const widths = ALIGN_END.map((_, column) => Math.max(...rows.map(row => row[column]?.text.length ?? 0)))

    return rows
      .map(row => row
        .map(({ style, text }, column) => {
          const padding = ' '.repeat((widths[column] ?? 0) - text.length)
          const painted = paint(text, style, colors)

          return ALIGN_END[column] ? `${ padding }${ painted }` : `${ painted }${ padding }`
        })
        .join(SEPARATOR)
        .trimEnd())
      .join('\n')
  }

  /**
   * @description Drop the laps and restart the clock.
   *
   * @example
   *
   * ```ts
   * stopwatch.reset()
   *
   * ```
   */
  reset (): this {
    const now = performance.now()

    this.#laps.length = 0
    this.#started_at = now
    this.#lap_started_at = now

    return this
  }

}

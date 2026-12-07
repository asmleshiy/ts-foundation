import { RuntimeFailure, TypeFailure } from '../../exceptions'

/**
 * @description A parsed five-field cron expression: one flag per value of each field, `weekdays` folded to 0–6
 * (Sunday 0), and whether day of month and day of week each match every value.
 */
export type CronExpression = {
  day_any: boolean
  days: readonly boolean[]
  hours: readonly boolean[]
  minutes: readonly boolean[]
  months: readonly boolean[]
  weekday_any: boolean
  weekdays: readonly boolean[]
}

type NextMatchArgs = {
  after: number
  expression: CronExpression
  zone: string
}

type Field = {
  max: number
  min: number
  name: string
  names?: readonly string[]
  offset?: number
}

const MINUTE_MS = 60_000 as const

const DAY_MS = 86_400_000 as const

const SEARCH_YEARS = 8 as const

const MONTH_NAMES = Object.freeze([
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MAY',
  'JUN',
  'JUL',
  'AUG',
  'SEP',
  'OCT',
  'NOV',
  'DEC',
] as const)

const WEEKDAY_NAMES = Object.freeze([
  'SUN',
  'MON',
  'TUE',
  'WED',
  'THU',
  'FRI',
  'SAT',
] as const)

/**
 * @description The longest each month gets, February counted in a leap year.
 */
const MONTH_DAYS = Object.freeze([31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const)

const FIELDS: readonly Field[] = Object.freeze([
  {
    max: 59,
    min: 0,
    name: 'minute',
  },
  {
    max: 23,
    min: 0,
    name: 'hour',
  },
  {
    max: 31,
    min: 1,
    name: 'day of month',
  },
  {
    max: 12,
    min: 1,
    name: 'month',
    names: MONTH_NAMES,
    offset: 1,
  },
  {
    max: 7,
    min: 0,
    name: 'day of week',
    names: WEEKDAY_NAMES,
    offset: 0,
  },
])

const PART = /^(\*|[^-/]+(?:-[^-/]+)?)(?:\/(\d+))?$/

const FORMATS = new Map<string, Intl.DateTimeFormat>()

const valueOf = (decorator: string, field: Field, text: string): number => {
  const index = field.names?.indexOf(text.toUpperCase()) ?? -1
  const value = (/^\d+$/).test(text)
    ? Number(text)
    : index === -1 ? Number.NaN : index + (field.offset ?? 0)

  if (!(value >= field.min && value <= field.max)) {
    throw new TypeFailure({
      message: `${ decorator } takes ${ field.min }–${ field.max } as the ${ field.name }, not '${ text }'`,
    })
  }

  return value
}

const parseField = (decorator: string, field: Field, text: string): boolean[] => {
  const flags = Array.from({ length: field.max + 1 }, () => false)

  for (const part of text.split(',')) {
    const [, base = '', stepText] = PART.exec(part) ?? []
    const [from, to] = base === '*' ? [] : base.split('-')
    const step = stepText === undefined ? 1 : Number(stepText)

    const steppedValue = stepText !== undefined && base !== '*' && to === undefined

    if (!base || step < 1 || steppedValue) {
      throw new TypeFailure({ message: `${ decorator } takes no '${ part }' as the ${ field.name }` })
    }

    const start = from === undefined ? field.min : valueOf(decorator, field, from)
    const end = from === undefined ? field.max : to === undefined ? start : valueOf(decorator, field, to)

    if (start > end) {
      throw new TypeFailure({ message: `${ decorator } takes no range '${ part }' as the ${ field.name }` })
    }

    for (let value = start; value <= end; value += step)
      flags[value] = true
  }

  return flags
}

const isEvery = (flags: readonly boolean[], min: number): boolean => flags.every((flag, value) => value < min || flag)

/**
 * @description Parses `at`: five fields separated by spaces, minute, hour, day of month, month and day of week, each
 * `*`, a value, a range `a-b`, a step `*\/n` or `a-b/n`, or a comma list of them; months `JAN`–`DEC` and days
 * `SUN`–`SAT` by name in any case, day of week `0` and `7` both Sunday. Throws `TypeFailure` for anything else and
 * for an expression no date matches.
 */
export const parseCron = (decorator: string, at: unknown): CronExpression => {
  const fields = typeof at === 'string' ? at.trim().split(/\s+/) : []

  if (fields.length !== FIELDS.length) {
    throw new TypeFailure({ message: `${ decorator } takes a five-field cron expression as at` })
  }

  const [minutes, hours, days, months, weekdaysAndSunday] = FIELDS.map((field, index) => parseField(
    decorator,
    field,
    fields[index] ?? '',
  )) as [boolean[], boolean[], boolean[], boolean[], boolean[]]
  const weekdays = weekdaysAndSunday.slice(0, 7)

  weekdays[0] = Boolean(weekdays[0] || weekdaysAndSunday[7])

  const expression: CronExpression = {
    day_any: isEvery(days, 1),
    days,
    hours,
    minutes,
    months,
    weekday_any: isEvery(weekdays, 0),
    weekdays,
  }

  const firstDay = days.indexOf(true)
  const matchesSomeDay = !expression.weekday_any
    || MONTH_DAYS.some((length, index) => Boolean(months[index + 1]) && length >= firstDay)

  if (!matchesSomeDay) throw new TypeFailure({ message: `${ decorator } takes a cron expression some date matches` })

  return expression
}

const formatOf = (zone: string): Intl.DateTimeFormat => {
  let format = FORMATS.get(zone)

  if (!format) {
    format = new Intl.DateTimeFormat('en-US', {
      day: 'numeric',
      hour: 'numeric',
      hourCycle: 'h23',
      minute: 'numeric',
      month: 'numeric',
      timeZone: zone,
      year: 'numeric',
    })
    FORMATS.set(zone, format)
  }

  return format
}

/**
 * @description `tz` as an IANA zone name, the process's own when `undefined`; `TypeFailure` for a name the runtime
 * does not know.
 */
export const zoneOf = (decorator: string, tz: unknown): string => {
  if (tz === undefined) return new Intl.DateTimeFormat().resolvedOptions().timeZone

  if (typeof tz !== 'string' || !tz) throw new TypeFailure({ message: `${ decorator } takes a time zone name as tz` })

  try {
    formatOf(tz)
  }
  catch {
    throw new TypeFailure({ message: `${ decorator } takes a time zone the runtime knows as tz, not '${ tz }'` })
  }

  return tz
}

/**
 * @description The wall-clock minute of `instant` in `zone`, as the UTC time of the same fields.
 */
const wallOf = (zone: string, instant: number): number => {
  const parts: Record<string, number> = {}

  for (const { type, value } of formatOf(zone).formatToParts(instant))
    parts[type] = Number(value)

  return Date.UTC(parts.year ?? 0, (parts.month ?? 1) - 1, parts.day ?? 1, parts.hour ?? 0, parts.minute ?? 0)
}

const offsetAt = (zone: string, instant: number): number => {
  const minute = Math.floor(instant / MINUTE_MS) * MINUTE_MS

  return wallOf(zone, instant) - minute
}

/**
 * @description The instant of the wall-clock minute `wall` in `zone`: the earlier of two for a time that occurs twice,
 * the first instant after the gap for one that does not occur.
 */
const instantOf = (zone: string, wall: number): number => {
  const before = offsetAt(zone, wall - DAY_MS)
  const after = offsetAt(zone, wall + DAY_MS)
  const found = [wall - before, wall - after].filter(instant => wallOf(zone, instant) === wall)

  if (found.length > 0) return Math.min(...found)

  let low = Math.min(wall - before, wall - after)
  let high = Math.max(wall - before, wall - after)

  while (high - low > MINUTE_MS) {
    const half = Math.floor((high - low) / 2 / MINUTE_MS) * MINUTE_MS
    const middle = low + half

    if (wallOf(zone, middle) < wall) low = middle
    else high = middle
  }

  return high
}

const dayMatches = (expression: CronExpression, date: Date): boolean => {
  const day = expression.days[date.getUTCDate()] ?? false
  const weekday = expression.weekdays[date.getUTCDay()] ?? false

  if (expression.day_any) return weekday

  if (expression.weekday_any) return day

  return day || weekday
}

/**
 * @description The first instant after `after` whose wall-clock minute in `zone` matches `expression`; each matching
 * wall-clock minute once: a minute that occurs twice at its first occurrence, one that does not occur at the first
 * instant after the gap.
 */
export const nextMatch = ({ after, expression, zone }: NextMatchArgs): number => {
  let wall = wallOf(zone, after) + MINUTE_MS
  const span = SEARCH_YEARS * 366 * DAY_MS
  const limit = wall + span

  while (wall < limit) {
    const date = new Date(wall)
    const year = date.getUTCFullYear()
    const month = date.getUTCMonth()
    const day = date.getUTCDate()
    const hour = date.getUTCHours()

    if (!expression.months[month + 1]) {
      wall = Date.UTC(year, month + 1)
    }
    else if (!dayMatches(expression, date)) {
      wall = Date.UTC(year, month, day + 1)
    }
    else if (!expression.hours[hour]) {
      wall = Date.UTC(year, month, day, hour + 1)
    }
    else if (expression.minutes[date.getUTCMinutes()]) {
      const instant = instantOf(zone, wall)

      if (instant > after) return instant

      wall += MINUTE_MS
    }
    else {
      wall += MINUTE_MS
    }
  }

  throw new RuntimeFailure({ message: `no match of the cron expression within ${ SEARCH_YEARS } years` })
}

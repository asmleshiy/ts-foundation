
export const isNil = (value: unknown): value is (null | undefined) => value === null || value === undefined

export const exact = <T extends object> (arg: T): T => arg

export const sleep = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms))

export const isTrue = (value: unknown): boolean => {
  switch (typeof value) {
    case 'boolean': return value
    case 'string': return ['true', '1', 'on', 'yes', 'ok'].includes(String(value).toLocaleLowerCase())
    case 'number': return Boolean(value)
    case 'object': return value instanceof Date
      ? value.toString() !== new Date(NaN).toString()
      : Boolean(value)
    default: return Boolean(value)
  }
}

export const inRange = (value: number, min: number, max: number): boolean => value >= min && value < max

export const isNilOrEmpty = <T> (array: T[]): boolean => !Boolean(array?.length)

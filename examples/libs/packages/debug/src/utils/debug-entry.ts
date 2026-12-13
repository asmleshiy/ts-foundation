import { DebugEntry } from '../types/debug.types'

type DebugEntryOfArgs = {

  /**
   * The first argument of the call: a message, an error or a record.
   */
  head: unknown

  /**
   * The other arguments: fields, a stack, an error, and Nest's context last.
   */
  params?: readonly unknown[]

  /**
   * The sender when neither a record nor Nest's context names one.
   */
  sender: string
}

type Fields = Omit<DebugEntry, 'args' | 'message' | 'sender'> & {
  args: Record<string, unknown>
  message?: string
  sender?: string
}

/**
 * @description The keys a record keeps as its own fields; any other key goes into `args`.
 */
const OWN_KEYS: ReadonlySet<string> = new Set(['code', 'message', 'method', 'sender', 'span_id', 'stack', 'trace_id'])

/**
 * @description The keys of the library's `LogArgs` a record does not write.
 */
const DROPPED_KEYS: ReadonlySet<string> = new Set(['cause', 'level', 'name', 'scope'])

const STACK = /\n\s+at /

const isStack = (value: unknown): value is string => typeof value === 'string' && STACK.test(value)

const isContext = (value: unknown): value is string => typeof value === 'string' && !isStack(value)

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null && !Array.isArray(value) && !(value instanceof Error)
}

const fieldsOf = (records: readonly Record<string, unknown>[]): Fields => {
  const fields: Fields = { args: {} }
  const own: Record<string, unknown> = {}

  for (const record of records) {
    for (const [key, value] of Object.entries(record)) {
      if (value === undefined || DROPPED_KEYS.has(key)) continue

      if (key === 'args' && isRecord(value)) {
        Object.assign(own, value)
      }
      else if (OWN_KEYS.has(key)) {
        Object.assign(fields, { [key]: key === 'message' ? String(value) : value })
      }
      else {
        fields.args[key] = value
      }
    }
  }

  Object.assign(fields.args, own)

  return fields
}

/**
 * @description One record from any form of a log call: `(message, fields)`, `(record)`, `(error, fields?)`, and
 * Nest's own `(message, stack?, context)`. A string first argument is the message, an error's message and stack are
 * kept; a record's `sender`, `method`, `code`, `message`, `stack`, `span_id` and `trace_id` are its own fields, its
 * `args` and every other key go into `args` as written (`args` winning on a clash), and `cause`, `level`, `name` and
 * `scope` are dropped. `sender` is the record's, else Nest's context (the last string that is not a stack), else
 * `sender`. A record it gave passes through unchanged.
 */
export const debugEntryOf = ({ head, params = [], sender }: DebugEntryOfArgs): DebugEntry => {
  const records = [head, ...params].filter(isRecord)
  const errors = [head, ...params].filter(value => value instanceof Error)
  const fields = fieldsOf(records)
  const context = [...params]
    .reverse()
    .find(isContext)

  const message = typeof head === 'string'
    ? head
    : head instanceof Error ? head.message : fields.message ?? ''

  const { args, code, method, span_id, stack, trace_id } = fields

  return {
    sender: fields.sender ?? context ?? sender,
    method,
    code,
    message,
    args: Object.keys(args).length > 0 ? args : undefined,
    stack: stack ?? errors[0]?.stack ?? params.find(isStack),
    span_id,
    trace_id,
  }
}

import { OperationCanceledIssue } from '../../exceptions'
import { sleep } from '../../utils'

import { CallContext } from './decorate'
import { isPromiseLike } from './promise'

type Located = {
  field: boolean
  index: number
  signal: AbortSignal
}

type Prepared = {
  context: CallContext
  run: RunSignal | undefined
}

const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  if (typeof value !== 'object' || value === null) return false

  const prototype: unknown = Object.getPrototypeOf(value)

  return prototype === Object.prototype || prototype === null
}

/**
 * @description The first argument, left to right, that is an `AbortSignal` or a plain object holding one under
 * `signal`.
 */
const locateSignal = (params: unknown[]): Located | undefined => {
  for (const [index, param] of params.entries()) {
    if (param instanceof AbortSignal) {
      return {
        field: false,
        index,
        signal: param,
      }
    }

    if (isPlainObject(param) && param.signal instanceof AbortSignal) {
      return {
        field: true,
        index,
        signal: param.signal,
      }
    }
  }

  return undefined
}

/**
 * @description The context a call starts with: the signal its arguments hold, if any.
 */
export const contextOf = (params: unknown[]): CallContext => {
  const signal = locateSignal(params)?.signal

  return signal ? { signal } : {}
}

export const canceledBy = (signal: AbortSignal): OperationCanceledIssue => new OperationCanceledIssue({
  cause: signal.reason,
})

/**
 * @description Throws `OperationCanceledIssue` when the call's signal has already aborted.
 */
export const checkSignal = (signal: AbortSignal | undefined): void => {
  if (signal?.aborted) throw canceledBy(signal)
}

/**
 * @description A rejected promise when the call's signal has already aborted, for a decorator whose wrapper is
 * not async; `undefined` otherwise.
 */
export const abortedCall = (signal: AbortSignal | undefined): Promise<never> | undefined =>
  signal?.aborted ? Promise.reject(canceledBy(signal)) : undefined

const withSignal = (params: unknown[], located: Located, signal: AbortSignal | undefined): unknown[] => {
  const copy = [...params]

  if (!located.field) {
    copy[located.index] = signal

    return copy
  }

  const rest = { ...params[located.index] as Record<string, unknown> }

  delete rest.signal

  copy[located.index] = signal === undefined
    ? rest
    : {
      ...rest,
      signal,
    }

  return copy
}

/**
 * @description The arguments without their signal: the bare argument as `undefined`, the object's `signal` field
 * dropped from a copy.
 */
export const withoutSignal = (params: unknown[]): unknown[] => {
  const located = locateSignal(params)

  return located ? withSignal(params, located, undefined) : params
}

/**
 * @description The arguments a method gets: `signal` in place of the one they hold; arguments holding none, or
 * holding `signal` itself, unchanged.
 */
export const paramsWithSignal = (params: unknown[], signal: AbortSignal | undefined): unknown[] => {
  if (!signal) return params

  const located = locateSignal(params)

  return located && located.signal !== signal ? withSignal(params, located, signal) : params
}

/**
 * @description `promise`, or a rejection with `OperationCanceledIssue` as soon as `signal` aborts.
 */
export const untilAborted = <T> (promise: PromiseLike<T>, signal: AbortSignal | undefined): Promise<T> => {
  if (!signal) return Promise.resolve(promise)
  if (signal.aborted) return Promise.reject(canceledBy(signal))

  return new Promise<T>((resolve, reject) => {
    const abort = (): void => reject(canceledBy(signal))
    const stop = (): void => signal.removeEventListener('abort', abort)

    signal.addEventListener('abort', abort, { once: true })
    promise.then(
      value => {
        stop()
        resolve(value)
      },
      (error: unknown) => {
        stop()
        reject(error)
      },
    )
  })
}

/**
 * @description Waits `ms`, or rejects with `OperationCanceledIssue` as soon as `signal` aborts.
 */
export const abortableSleep = (ms: number, signal: AbortSignal | undefined): Promise<void> => {
  if (!signal) return sleep(ms)
  if (signal.aborted) return Promise.reject(canceledBy(signal))

  return new Promise<void>((resolve, reject) => {
    const abort = (): void => {
      clearTimeout(timer)
      reject(canceledBy(signal))
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort)
      resolve()
    }, ms)

    signal.addEventListener('abort', abort, { once: true })
  })
}

/**
 * @description The signal of a run shared by concurrent callers: it aborts once every caller that joined with a
 * signal has aborted, and never once a caller without one has joined.
 */
class RunSignal {

  readonly #controller = new AbortController()
  readonly #stops: (() => void)[] = []

  #closed = false
  #open = 0
  #pinned = false

  get signal (): AbortSignal {
    return this.#controller.signal
  }

  join (signal: AbortSignal | undefined): void {
    if (this.#closed) return

    if (!signal) {
      this.#pinned = true

      return
    }

    if (signal.aborted) return

    const abort = (): void => {
      this.#open--

      if (!this.#pinned && this.#open === 0) this.#controller.abort(signal.reason)
    }

    this.#open++
    signal.addEventListener('abort', abort, { once: true })
    this.#stops.push(() => signal.removeEventListener('abort', abort))
  }

  close (): void {
    this.#closed = true
    this.#stops.splice(0).forEach(stop => stop())
  }

}

const RUNS = new WeakMap<object, RunSignal>()

/**
 * @description The context a shared run starts with: its own, holding only the run's signal when the starter has
 * one, empty otherwise.
 */
export const prepareRun = ({ signal }: CallContext): Prepared => {
  if (!signal) {
    return {
      context: {},
      run: undefined,
    }
  }

  const run = new RunSignal()

  return {
    context: { signal: run.signal },
    run,
  }
}

/**
 * @description Ties a run to the value callers share, until it settles.
 */
export const trackRun = (value: unknown, run: RunSignal | undefined): void => {
  if (!run) return

  if (!isPromiseLike(value)) {
    run.close()

    return
  }

  RUNS.set(value, run)

  const close = (): void => run.close()

  value.then(close, close)
}

/**
 * @description What a caller of a shared promise gets: the caller joins the promise's run, keeping it alive
 * without a signal; with one, it stops waiting once its own signal aborts.
 */
export const followPromise = <T> (promise: Promise<T>, signal: AbortSignal | undefined): Promise<T> => {
  RUNS.get(promise)?.join(signal)

  return signal ? untilAborted(promise, signal) : promise
}

/**
 * @description `followPromise` for a value that may not be a promise; a value is returned as is.
 */
export const follow = (value: unknown, signal: AbortSignal | undefined): unknown => {
  if (!isPromiseLike(value)) return value

  RUNS.get(value)?.join(signal)

  return signal ? untilAborted(value, signal) : value
}

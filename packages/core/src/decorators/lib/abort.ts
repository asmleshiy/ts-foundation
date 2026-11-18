import { OperationCanceledIssue } from '../../exceptions'
import { sleep } from '../../utils'

import { isPromiseLike } from './decorate'

type Located = {
  field: boolean
  index: number
  signal: AbortSignal
}

type Prepared = {
  params: unknown[]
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

export const signalOf = (params: unknown[]): AbortSignal | undefined => locateSignal(params)?.signal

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
export const abortedCall = (params: unknown[]): Promise<never> | undefined => {
  const signal = signalOf(params)

  return signal?.aborted ? Promise.reject(canceledBy(signal)) : undefined
}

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
 * @description The arguments a shared run starts with: the caller's signal replaced by the run's own, when the
 * caller passed one.
 */
export const prepareRun = (params: unknown[]): Prepared => {
  const located = locateSignal(params)

  if (!located) {
    return {
      params,
      run: undefined,
    }
  }

  const run = new RunSignal()

  return {
    params: withSignal(params, located, run.signal),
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
export const followPromise = <T> (promise: Promise<T>, params: unknown[]): Promise<T> => {
  const signal = signalOf(params)

  RUNS.get(promise)?.join(signal)

  return signal ? untilAborted(promise, signal) : promise
}

/**
 * @description `followPromise` for a value that may not be a promise; a value is returned as is.
 */
export const follow = (value: unknown, params: unknown[]): unknown => {
  if (!isPromiseLike(value)) return value

  const signal = signalOf(params)

  RUNS.get(value)?.join(signal)

  return signal ? untilAborted(value, signal) : value
}

import {
  BulkFailure,
  FailedEntry,
  isBulkFailure,
  isIssue,
  Issue,
  RuntimeFailure,
  TypeFailure,
} from '../../exceptions'
import { scopeOf } from '../../lifecycle/lib/scope'
import { isCanceled, messageOf } from '../../operators/lib/caught'

import { checkSignal } from './abort'
import {
  classNameOf,
  decorate,
  decorateFn,
  Wrap,
} from './decorate'
import { checkErrorFilter, matchesErrorFilter } from './error-filter'
import {
  ErrorFilter,
  SplitArgs,
  SplitDecorator,
  SplitFnDecorator,
} from './method.types'
import { recordEvent } from './telemetry'

const DECORATOR = 'Method.Split'

/**
 * @description Entries still to send, each by its index in the batch with the issue that left it unsent, if any.
 */
type Part = {
  index: number
  issue?: Issue
}[]

type UncheckedArgs = {
  max_calls?: unknown
  rejected?: unknown
  retry?: unknown
}

const checkArgs = (args: UncheckedArgs & object): void => {
  const { max_calls, rejected, retry } = args

  checkErrorFilter(DECORATOR, args)

  if (max_calls !== undefined && !(Number.isInteger(max_calls) && (max_calls as number) > 0)) {
    throw new TypeFailure({ message: `${ DECORATOR } takes a positive integer as max_calls` })
  }

  if (rejected !== undefined && typeof rejected !== 'function') {
    throw new TypeFailure({ message: `${ DECORATOR } takes a function as rejected` })
  }

  if (retry !== undefined) {
    if (typeof retry !== 'object' || retry === null) {
      throw new TypeFailure({ message: `${ DECORATOR } takes a filter as retry` })
    }

    checkErrorFilter(`${ DECORATOR } retry`, retry)
  }
}

/**
 * @description The entries of a part by issue, in their order, so those failing with one issue are rejected together.
 */
const byIssue = (part: Required<Part[number]>[]): Map<Issue, number[]> => {
  const groups = new Map<Issue, number[]>()

  part.forEach(({ index, issue }) => groups.set(issue, [...groups.get(issue) ?? [], index]))

  return groups
}

const buildSplit = <T> (args?: SplitArgs<T> & ErrorFilter): Wrap => {
  checkArgs(args || {})
  const foundationScope = scopeOf(DECORATOR, args?.scope)

  const { max_calls, rejected, retry } = args || {}

  const halved = (e: unknown): boolean => matchesErrorFilter(args || {}, e)

  const retried = (issue: Issue): boolean => retry !== undefined && matchesErrorFilter(retry, issue)

  return (method, scope) => async call => {
    const { signal } = call.context
    const [entries, ...rest] = call.params

    if (!Array.isArray(entries)) {
      throw new TypeFailure({ message: `${ DECORATOR } takes a method whose first argument is an array of entries` })
    }

    if (entries.length === 0) return await method(call)

    const batch = entries as T[]
    const budget = max_calls ?? batch.length * 2
    const failed: FailedEntry[] = []
    const pending: Part[] = [batch.map((_, index) => ({ index }))]

    let calls = 0
    let rejection: { e: unknown } | undefined

    const source = {
      decorator: DECORATOR,
      function: scope.functionOf(call.self),
      scope: foundationScope.name,
    }

    const resent = (reason: 'halved' | 'retried', size: number, error: unknown): void => {
      recordEvent(foundationScope, {
        ...source,
        error,
        name: 'split',
        reason,
        size,
      })
    }

    const issueOf = (e: unknown): Issue => isIssue(e)
      ? e
      : new RuntimeFailure({
        cause: e,
        message: messageOf(e),
        method: scope.name,
        sender: classNameOf(call.self) ?? 'unknown',
      })

    const reject = async (indexes: number[], issue: Issue, reason: 'failed' | 'max_calls'): Promise<void> => {
      recordEvent(foundationScope, {
        ...source,
        error: issue,
        name: 'split.rejected',
        reason,
        size: indexes.length,
      })

      if (!rejected) {
        failed.push(...indexes.map(index => ({ index, issue })))

        return
      }

      try {
        await rejected(indexes.map(index => batch[index] as T), issue)
      }
      catch (e: unknown) {
        rejection ??= { e }
      }
    }

    const rejectAll = async (
      part: Required<Part[number]>[],
      reason: 'failed' | 'max_calls' = 'failed',
    ): Promise<void> => {
      for (const [issue, indexes] of byIssue(part)) {
        await reject(indexes, issue, reason)
      }
    }

    const sortOut = async (part: Part, failure: BulkFailure): Promise<void> => {
      const again: Part = []
      const refused: Required<Part[number]>[] = []

      failure.failed.forEach(({ index, issue }) => {
        const entry = part[index]

        if (entry === undefined) return
        if (retried(issue)) again.push({ index: entry.index, issue })
        else refused.push({ index: entry.index, issue })
      })

      if (again.length) {
        resent('retried', again.length, failure)
        pending.unshift(again)
      }

      await rejectAll(refused)
    }

    while (pending.length) {
      checkSignal(signal)

      const part = pending.shift() as Part

      if (calls >= budget) {
        await rejectAll(part as Required<Part[number]>[], 'max_calls')

        continue
      }

      calls++

      try {
        await method({
          ...call,
          params: [part.map(({ index }) => batch[index]), ...rest],
        })
      }
      catch (e: unknown) {
        if (isCanceled(e)) throw e

        if (isBulkFailure(e)) {
          await sortOut(part, e)

          continue
        }

        if (!halved(e)) throw e

        const issue = issueOf(e)
        const sent = part.map(({ index }) => ({ index, issue }))

        if (sent.length === 1) {
          await rejectAll(sent)

          continue
        }

        const middle = Math.ceil(sent.length / 2)

        resent('halved', sent.length, e)

        pending.unshift(sent.slice(0, middle), sent.slice(middle))
      }
    }

    if (rejection) throw rejection.e

    if (failed.length) {
      throw new BulkFailure({
        args: { failed: failed.sort((a, b) => a.index - b.index) },
        message: `${ failed.length } of ${ batch.length } entries failed`,
        method: scope.name,
        sender: classNameOf(call.self) ?? 'unknown',
      })
    }
  }
}

/**
 * @description Sends a failed batch again in parts, so the entries that make it fail no longer cost the others. The
 * method takes the entries array and returns `Promise<void>`, as under `Method.Bulk`:
 *
 * - On a `BulkFailure`, the entries it lists failed and the others were taken. A failed entry whose issue matches
 *   `retry` is sent again, with the other such entries, in a call of their own; any other is rejected.
 * - On an error matching the filter (`where`, `where_not` or `if`; every error without one), the batch failed as a
 *   whole without saying why: it is halved, each half sent in a call of its own, and halved again while it fails, so a
 *   single entry still failing is rejected. One bad entry in 100 costs about 14 calls instead of 100.
 * - Any other error, or a cancel, is thrown as is: the parts sent before it stay sent.
 *
 * Parts are sent one after another, in the batch's order; `max_calls` (twice the batch's size unless set) caps the
 * calls per batch, the entries not yet taken then being rejected. A rejected entry goes to `rejected`, those failing
 * with one issue together, and the call resolves; without `rejected`, the call rejects with a `BulkFailure` listing
 * them by their index in the batch. An error that is not an issue reaches `rejected` as a `RuntimeFailure`, as
 * `TryCatch` would give it. A rejection of `rejected` is thrown once the batch is done.
 *
 * Stack it under `Bulk` and a reporting `TryCatch`, above `Retry`: `Retry` then retries a transient error on each part,
 * and `Split` acts on what `Retry` does not match or gave up on. Sending a part again assumes a failed call took none
 * of it, so the API must accept a repeated entry, as `Bulk` delivers at least once already. `rejected` takes no
 * instance: decorator args are read when the class is defined, so a dead-letter handler is a function of its own.
 *
 * With a telemetry hook in its scope, each part sent again records a `split` event, `halved` or `retried`, and each
 * group of rejected entries a `split.rejected` event, `failed` or left unsent at `max_calls`, with their count.
 *
 * @example
 *
 * ```ts
 * // a 4xx: the API refused what it was sent
 * const isRefusedByData = (e: unknown): boolean =>
 *   e instanceof UpstreamFailure && Number((e.args as { status?: number } | undefined)?.status) < 500
 *
 * const DeadLetters = Broadcast.channel<DeadLetter<Event>>('analytics.dead-letters')
 *
 * const deadLetters = Fn.compose(
 *   Fn.TryCatch({ logging: { args: (entries: Event[]) => ({ count: entries.length }) } }),
 *   Fn.Broadcast({ channel: DeadLetters }),
 *   async (entries: Event[], issue: Issue): Promise<DeadLetter<Event>> => ({
 *     code: issue.code,
 *     entries,
 *     message: issue.message,
 *   }),
 * )
 *
 * class Analytics {
 *
 *   @Method.Bulk<Event>({ amount: 100, shared: 'analytics.events' })
 *   @Method.TryCatch({ logging: true })
 *   @Method.Split<Event>({
 *     if: isRefusedByData,
 *     rejected: deadLetters,
 *     retry: { where: [UpstreamUnavailableFailure] },
 *   })
 *   @Method.Retry({ where: [ConnectionFailure, UpstreamUnavailableFailure] })
 *   @Method.TryCatch({ transform: [esBulkIssueOf] })
 *   async send (events: Event[]): Promise<void> { … }
 *
 * }
 * ```
 */
export function Split<T = never> (args?: SplitArgs<T> & ErrorFilter): SplitDecorator<T> {
  return decorate(buildSplit(args))
}

/**
 * @description The function form of `Method.Split`: `Fn.Split(args)(fn)` returns a wrapper of `fn`'s type.
 */
export function SplitFn<T = never> (args?: SplitArgs<T> & ErrorFilter): SplitFnDecorator<T> {
  return decorateFn(buildSplit(args))
}

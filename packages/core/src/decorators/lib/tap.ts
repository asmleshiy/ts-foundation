import {
  isIssue,
  Issue,
  RuntimeFailure,
  TypeFailure,
} from '../../exceptions'
import { registerDisposer } from '../../lifecycle/lib/registry'
import { scopeOf, TsFoundationScope } from '../../lifecycle/lib/scope'
import { isCanceled, messageOf } from '../../operators/lib/caught'

import { checkChannel, publishOn } from './broadcast'
import {
  classNameOf,
  decorate,
  decorateFn,
  Wrap,
} from './decorate'
import {
  TapArgs,
  TapDecorator,
  TapEntry,
  TapFnDecorator,
} from './method.types'
import { report } from './try-catch'

const DECORATOR = 'Method.Tap'

type Kind = TapEntry['kind']

type Pick = (...args: unknown[]) => unknown

type UncheckedArgs = {
  await?: unknown
  channel?: unknown
  error?: unknown
  in?: unknown
  out?: unknown
  sink?: unknown
}

/**
 * @description The entries an owner has in flight, and the disposer waiting for them while there are any.
 */
type InFlight = {
  entries: Set<Promise<void>>
  unregister?: () => void
}

/**
 * @description Where a call's entries come from, and where failures to send them are reported.
 */
type Source = {
  call_id: string
  function: string
  method: string
  scope: TsFoundationScope
  sender: string
}

const PICKS = ['in', 'out', 'error'] as const

const checkArgs = (args: UncheckedArgs): void => {
  const picks = PICKS.filter(key => args[key] !== undefined)

  if (!picks.length) {
    throw new TypeFailure({ message: `${ DECORATOR } takes at least one of in, out and error` })
  }

  picks.forEach(key => {
    if (typeof args[key] !== 'function') throw new TypeFailure({ message: `${ DECORATOR } takes a function as ${ key }` })
  })

  const targets = [args.channel, args.sink].filter(target => target !== undefined)

  if (targets.length !== 1) {
    throw new TypeFailure({ message: `${ DECORATOR } takes either channel or sink` })
  }

  if (args.channel !== undefined) checkChannel(DECORATOR, args.channel)

  if (args.sink !== undefined && typeof args.sink !== 'function') {
    throw new TypeFailure({ message: `${ DECORATOR } takes a function as sink` })
  }

  if (args.await !== undefined && typeof args.await !== 'boolean') {
    throw new TypeFailure({ message: `${ DECORATOR } takes a boolean as await` })
  }
}

/**
 * @description The issue of a failure to pick or send an entry: an issue as it is, any other error a
 * `RuntimeFailure` naming the entry.
 */
const failureOf = (caught: unknown, kind: Kind, source: Source): Issue => isIssue(caught)
  ? caught
  : new RuntimeFailure({
    cause: caught,
    message: `${ DECORATOR }: the ${ kind } entry failed: ${ messageOf(caught) }`,
    method: source.method,
    sender: source.sender,
  })

const reportFailure = (caught: unknown, kind: Kind, source: Source): void => report({
  decorator: DECORATOR,
  function: source.function,
  issue: failureOf(caught, kind, source),
  level: 'error',
  method: source.method,
  picked: undefined,
  scope: source.scope,
  sender: source.sender,
})

const buildTap = (args: TapArgs<unknown[], unknown[], unknown[], unknown, unknown, unknown, unknown> | undefined): Wrap => {
  checkArgs(args || {})

  const foundationScope = scopeOf(DECORATOR, args?.scope)
  const {
    await: awaited = false,
    channel,
    error,
    in: before,
    out,
    sink,
  } = args || {}
  const picks: Partial<Record<Kind, Pick>> = {
    error: error as Pick | undefined,
    in: before,
    out,
  }
  const inFlight = new WeakMap<object, InFlight>()

  /**
   * @description Keeps `sent` until it settles, `TsFoundation.dispose` of `owner` or the scope waiting for it.
   */
  const track = (owner: object, sent: Promise<void>): void => {
    const held = inFlight.get(owner) ?? { entries: new Set() }

    inFlight.set(owner, held)
    held.entries.add(sent)
    held.unregister ??= registerDisposer(owner, async () => {
      held.unregister = undefined
      await Promise.allSettled([...held.entries])
    }, foundationScope)

    void sent.finally(() => {
      held.entries.delete(sent)

      if (held.entries.size) return

      held.unregister?.()
      held.unregister = undefined
    })
  }

  return (method, scope) => async call => {
    const owner = scope.ownerOf(call.self)
    const source: Source = {
      call_id: crypto.randomUUID(),
      function: scope.functionOf(call.self),
      method: scope.name,
      scope: foundationScope,
      sender: classNameOf(call.self) ?? 'unknown',
    }

    const send = async (entry: TapEntry, signal: AbortSignal | undefined): Promise<void> => {
      try {
        if (sink) await sink(entry)

        if (channel) {
          await publishOn({
            channel: channel.name,
            data: entry,
            decorator: DECORATOR,
            function: source.function,
            method: source.method,
            owner,
            scope: foundationScope,
            signal,
            what: 'entries',
          })
        }
      }
      catch (caught) {
        reportFailure(caught, entry.kind, source)
      }
    }

    /**
     * @description Picks the entry of `kind` and sends it: awaited with `await`, in the background otherwise.
     * A pick that throws is reported; one returning `undefined` sends nothing.
     */
    const emit = async (kind: Kind, params: unknown[]): Promise<void> => {
      const pick = picks[kind]

      if (!pick) return

      let data: unknown

      try {
        data = pick(...params)
      }
      catch (caught) {
        reportFailure(caught, kind, source)

        return
      }

      if (data === undefined) return

      const entry = {
        call_id: source.call_id,
        data,
        kind,
        method: source.method,
        sender: source.sender,
      } as TapEntry

      if (awaited) {
        await send(entry, call.context.signal)

        return
      }

      track(owner, send(entry, undefined))
    }

    await emit('in', call.params)

    let result: unknown

    try {
      result = await method(call)
    }
    catch (caught) {
      if (!isCanceled(caught)) {
        const issue = isIssue(caught)
          ? caught
          : new RuntimeFailure({
            cause: caught,
            message: messageOf(caught),
            method: source.method,
            sender: source.sender,
          })

        await emit('error', [issue, ...call.params])
      }

      throw caught
    }

    await emit('out', [result, ...call.params])

    return result
  }
}

/**
 * @description Sends an entry picked from each call to `channel` or `sink`, passing the call through unchanged: `in`
 * picks from the arguments before the method runs, `out` from the result and the arguments once it resolves, `error`
 * from the issue (an error that is not one as a `RuntimeFailure`) and the arguments once it rejects, nothing for a
 * canceled call. A pick returning `undefined` sends nothing, so a pick also samples or filters. An entry is
 * `{ kind, data, call_id, sender, method }`: `call_id` pairs a call's `in` entry with its `out` or `error` one, and is
 * what a listener dedupes on. At least one pick; `channel` or `sink`, not both; else `TypeFailure`.
 *
 * With `channel`, each entry is published on it as `Method.Broadcast` publishes, once the scope has a bus store: as
 * JSON, so picks return plain data (a `Date` arrives as a string), and a listener with `group` may get an entry more
 * than once. `sink` takes each entry for anything else.
 *
 * A failing pick, sink or publish is reported to the logger at `error`, once, and never fails the call; the method runs
 * after a failing `in`. Entries are sent in the background unless `await` is set, adding no latency, and
 * `TsFoundation.dispose()` (of the instance, the scope or everything) waits for those in flight, so a sink that never
 * settles holds it: bound a slow sink with `Fn.Timeout`. With `await`, the method runs once the `in` entry is handed
 * over and the call settles once the `out` or `error` one is: with `channel` and no bus store yet, the call waits for
 * one, so stack `Method.Timeout` above to bound it. Picks get the arguments and the result as they are, and must not
 * change them. Async methods only.
 *
 * Name the picks' parameter types, as below: `Tap` then infers the entry's type from what the picks return, and a
 * channel or a sink that cannot take those entries does not compile. With the arguments' types given instead,
 * `Method.Tap<[OrderInput, User], Order>({ … })`, the entries are left unchecked; name their types too,
 * `Method.Tap<[OrderInput, User], Order, OrderIn, OrderOut, OrderError>`, to check the picks against them.
 *
 * @example
 *
 * ```ts
 * const OrderJournal = Broadcast.channel<TapEntry<OrderIn, OrderOut, OrderError>>('orders.journal')
 *
 * class Orders {
 *
 *   @Method.Tap({
 *     channel: OrderJournal,
 *     error: (issue: Issue): OrderError => ({ code: issue.code }),
 *     in: (input: OrderInput, user: User): OrderIn => ({ sku: input.sku, user_id: user.id }),
 *     out: (order: Order): OrderOut => ({ order_id: order.id, total: order.total }),
 *   })
 *   async place (input: OrderInput, user: User): Promise<Order> { … }
 *
 * }
 * ```
 */
export function Tap<
  P extends unknown[] = unknown[],
  R = unknown,
  In = never,
  Out = never,
  Err = never,
  PIn extends unknown[] = P,
  POut extends unknown[] = P,
  PErr extends unknown[] = P,
  M = unknown
> (args: TapArgs<PIn, POut, PErr, R, In, Out, Err, M>): TapDecorator<PIn, POut, PErr, R> {
  return decorate(buildTap(args as TapArgs<unknown[], unknown[], unknown[], unknown, unknown, unknown, unknown>))
}

/**
 * @description The function form of `Method.Tap`: `Fn.Tap(args)(fn)` returns a wrapper of `fn`'s type.
 */
export function TapFn<
  P extends unknown[] = unknown[],
  R = unknown,
  In = never,
  Out = never,
  Err = never,
  PIn extends unknown[] = P,
  POut extends unknown[] = P,
  PErr extends unknown[] = P,
  M = unknown
> (args: TapArgs<PIn, POut, PErr, R, In, Out, Err, M>): TapFnDecorator<PIn, POut, PErr, R> {
  return decorateFn(buildTap(args as TapArgs<unknown[], unknown[], unknown[], unknown, unknown, unknown, unknown>))
}

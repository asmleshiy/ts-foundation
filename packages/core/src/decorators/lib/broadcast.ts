import {
  isIssue,
  OperationCanceledIssue,
  RuntimeFailure,
  StoreFailure,
  TypeFailure,
} from '../../exceptions'
import { registerDisposer } from '../../lifecycle/lib/registry'
import {
  scopeOf,
  storeOf,
  TsFoundationScope,
  whenStore,
} from '../../lifecycle/lib/scope'
import { TelemetryCarrier } from '../../lifecycle/lib/types'
import { isCanceled, messageOf } from '../../operators/lib/caught'
import { BusStore, BusUnsubscribe } from '../../stores'
import { Combine } from '../../types'
import { fromJson, toJson } from '../../utils'

import { canceledBy } from './abort'
import { BroadcastChannel, isChannel } from './channel'
import {
  classNameOf,
  decorate,
  decorateFn,
  qualifiedName,
  Wrap,
} from './decorate'
import {
  BroadcastArgs,
  BroadcastListenerArgs,
  BroadcastMethod,
  FnDecorator,
  ListenerMethod,
  TypedMethodDecorator,
} from './method.types'
import {
  Started,
  startingDecorator,
  startingFn,
} from './start'
import {
  carrierOf,
  recordEvent,
  traced,
} from './telemetry'
import { report } from './try-catch'

const DECORATOR = 'Method.Broadcast'
const LISTENER = 'Method.BroadcastListener'

type Envelope = {
  channel: string
  data?: unknown
  sent_at: string
  trace_context?: TelemetryCarrier | undefined
}

type Decoded = {
  data: unknown
  trace_context: TelemetryCarrier | undefined
}

type Listener = {
  channel: BroadcastChannel<unknown>
  concurrency: number
  group?: string
  scope: TsFoundationScope
}

type Listen = Combine<
  & Started
  & { listener: Listener }
>

type BusWait = {
  owner: object
  scope: TsFoundationScope
  signal: AbortSignal | undefined
}

type BusFailure = {
  cause: unknown
  channel: string
  decorator: string
  function: string
  method: string
  scope: TsFoundationScope
}

export const checkChannel = (decorator: string, channel: unknown): BroadcastChannel<unknown> => {
  if (!isChannel(channel)) {
    throw new TypeFailure({ message: `${ decorator } takes a channel made by Broadcast.channel` })
  }

  return channel
}

const checkListener = (args: BroadcastListenerArgs<unknown> | undefined): Listener => {
  const { channel, concurrency, group } = args || {}
  const checked = checkChannel(LISTENER, channel)
  const scope = scopeOf(LISTENER, args?.scope)

  if (concurrency !== undefined && (!Number.isInteger(concurrency) || concurrency < 1)) {
    throw new TypeFailure({ message: `${ LISTENER } takes concurrency as a positive integer` })
  }

  if (group === undefined) {
    if (concurrency !== undefined) {
      throw new TypeFailure({ message: `${ LISTENER } takes concurrency with a group only` })
    }

    return {
      channel: checked,
      concurrency: 1,
      scope,
    }
  }

  if (typeof group !== 'string' || group === '') {
    throw new TypeFailure({ message: `${ LISTENER } takes a non-empty group` })
  }

  return {
    channel: checked,
    concurrency: concurrency ?? 1,
    group,
    scope,
  }
}

const reportBusFailure = ({
  cause,
  channel,
  decorator,
  function: fn,
  method,
  scope,
}: BusFailure): void => report({
  decorator,
  function: fn,
  picked: undefined,
  issue: new StoreFailure({
    cause,
    message: `${ decorator }({ channel: '${ channel }' }): the bus failed`,
    method,
    sender: decorator,
  }),
  level: 'error',
  method,
  scope,
  sender: decorator,
})

/**
 * @description The scope's bus store: at once when it has one, otherwise once one is set, waiters taking it in the
 * order they came. Rejects with `OperationCanceledIssue` when `signal` aborts or `owner` or the scope is disposed
 * first.
 */
const busOf = ({ owner, scope, signal }: BusWait): Promise<BusStore> => {
  const bus = storeOf('bus', scope)

  if (bus) return Promise.resolve(bus)
  if (signal?.aborted) return Promise.reject(canceledBy(signal))

  return new Promise<BusStore>((resolve, reject) => {
    const stops: (() => void)[] = []
    const stop = (): void => stops.splice(0).forEach(fn => fn())
    const cancel = (issue: OperationCanceledIssue): void => {
      stop()
      reject(issue)
    }

    stops.push(whenStore('bus', store => {
      stop()
      resolve(store)
    }, scope))
    stops.push(registerDisposer(owner, () => cancel(new OperationCanceledIssue()), scope))

    if (!signal) return

    const abort = (): void => cancel(canceledBy(signal))

    signal.addEventListener('abort', abort, { once: true })
    stops.push(() => signal.removeEventListener('abort', abort))
  })
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * @description The text fields of an envelope's trace context; `undefined` when it holds none.
 */
const carrierFrom = (value: unknown): TelemetryCarrier | undefined => {
  if (!isRecord(value)) return undefined

  const fields = Object
    .entries(value)
    .filter((field): field is [string, string] => typeof field[1] === 'string')

  return fields.length ? Object.fromEntries(fields) : undefined
}

const decode = (message: string): Decoded | undefined => {
  const envelope = fromJson<unknown>(message)

  if (!isRecord(envelope)) return undefined

  return {
    data: envelope.data,
    trace_context: carrierFrom(envelope.trace_context),
  }
}

type Publish = {
  channel: string
  data: unknown
  decorator: string
  function: string
  method: string
  owner: object
  scope: TsFoundationScope
  signal: AbortSignal | undefined
  what: string
}

/**
 * @description Publishes `data` on `channel` once the scope has a bus store, as `Method.Broadcast` does: data JSON
 * cannot encode throws `TypeFailure` (naming it `what`), a wait for the store rejects as `busOf` does, a failing bus
 * is reported and resolves.
 */
export const publishOn = async ({
  channel,
  data,
  decorator,
  function: fn,
  method,
  owner,
  scope,
  signal,
  what,
}: Publish): Promise<void> => {
  const message = toJson<Envelope>({
    channel,
    data,
    sent_at: new Date().toISOString(),
    trace_context: carrierOf(scope),
  })

  if (message === undefined) {
    throw new TypeFailure({ message: `${ decorator }({ channel: '${ channel }' }) publishes ${ what } JSON can encode` })
  }

  const bus = await busOf({
    owner,
    scope,
    signal,
  })

  try {
    await bus.publish({
      channel,
      message,
    })
    recordEvent(scope, {
      channel,
      decorator,
      function: fn,
      name: 'broadcast.published',
      scope: scope.name,
    })
  }
  catch (cause) {
    reportBusFailure({
      cause,
      channel,
      decorator,
      function: fn,
      method,
      scope,
    })
  }
}

const buildBroadcast = (args: BroadcastArgs<unknown> | undefined): Wrap => {
  const { name } = checkChannel(DECORATOR, args?.channel)
  const foundationScope = scopeOf(DECORATOR, args?.scope)

  return (method, scope) => async call => {
    const result = await method(call)

    await publishOn({
      channel: name,
      data: result,
      decorator: DECORATOR,
      function: scope.functionOf(call.self),
      method: scope.name,
      owner: scope.unit(),
      scope: foundationScope,
      signal: call.context.signal,
      what: 'results',
    })

    return result
  }
}

/**
 * @description Subscribes `method` to the listener's channel once a bus store is registered, `concurrency` times (so
 * many members of its group), until `TsFoundation.dispose(owner)`. A rejection is reported, then the handler resolves
 * to the bus store.
 */
const listen = ({ listener, method, owner, self }: Listen): void => {
  const {
    channel,
    concurrency,
    group,
    scope,
  } = listener
  const unsubscribes: BusUnsubscribe[] = []

  let stopped = false

  const sender = classNameOf(self) ?? 'unknown'
  const fn = qualifiedName(self, method.name)

  const handled = (result: 'error' | 'ok'): void => recordEvent(scope, {
    channel: channel.name,
    decorator: LISTENER,
    function: fn,
    name: 'broadcast.handled',
    result,
    scope: scope.name,
  })

  const handler = async (message: string): Promise<void> => {
    const decoded = decode(message)

    if (!decoded) return

    const { telemetry } = scope

    const handle = async (): Promise<void> => {
      recordEvent(scope, {
        channel: channel.name,
        decorator: LISTENER,
        function: fn,
        name: 'broadcast.received',
        scope: scope.name,
      })

      try {
        await method.call(self, decoded.data)
        handled('ok')
      }
      catch (caught: unknown) {
        if (!isCanceled(caught)) handled('error')

        throw caught
      }
    }

    try {
      await (telemetry
        ? traced(telemetry, {
          attributes: {},
          function: fn,
          message: {
            carrier: decoded.trace_context,
            channel: channel.name,
          },
          name: `process ${ channel.name }`,
          scope: scope.name,
        }, handle)
        : handle())
    }
    catch (caught: unknown) {
      report({
        decorator: LISTENER,
        function: fn,
        picked: undefined,
        issue: isIssue(caught)
          ? caught
          : new RuntimeFailure({
            cause: caught,
            message: messageOf(caught),
            method: method.name,
            sender,
          }),
        level: 'error',
        method: method.name,
        scope,
        sender,
      })
    }
  }

  const member = (bus: BusStore): void => {
    void bus
      .subscribe({
        channel: channel.name,
        handler,
        ...group === undefined ? {} : { group },
      })
      .then(
        async stop => {
          if (stopped) await stop()
          else unsubscribes.push(stop)
        },
        (cause: unknown) => reportBusFailure({
          cause,
          channel: channel.name,
          decorator: LISTENER,
          function: fn,
          method: method.name,
          scope,
        }),
      )
  }

  const subscribe = (bus: BusStore): void => {
    for (let index = 0; index < concurrency; index++) {
      member(bus)
    }
  }

  const cancel = whenStore('bus', subscribe, scope)

  registerDisposer(owner, async () => {
    stopped = true
    cancel()
    await Promise.all(unsubscribes.splice(0).map(async stop => stop()))
  }, scope)
}

/**
 * @description Publishes what the method resolves to on `channel`, then resolves to it; a rejection publishes
 * nothing. The message is the JSON of `{ channel, data, sent_at }`: a result JSON cannot encode rejects with
 * `TypeFailure`, and a listener gets `data` as JSON gives it back (a `Date` as a string). The call waits for the
 * publish, so messages of one caller keep their order; a failing bus does not fail the call and is reported to
 * the logger set with `TsFoundation.setLogger` as a `StoreFailure`. Async methods only. With a telemetry hook in its
 * scope and a span active, the envelope also carries the span's trace context as `trace_context`.
 *
 * It publishes once a bus store is set on its scope, as `Method.BroadcastListener` subscribes: the method runs,
 * then the call waits for the store, and calls waiting for it publish in the order they were made. A waiting call
 * rejects with `OperationCanceledIssue`, its result unpublished, when its `AbortSignal` aborts or on
 * `TsFoundation.dispose()` or `dispose(scope)`. A scope that never gets a bus store holds the call: stack
 * `Method.Timeout` above `Broadcast` to bound it.
 *
 * @example
 *
 * ```ts
 * const UserCreated = Broadcast.channel<User>('users.created')
 *
 * class Users {
 *
 *   @Method.Broadcast({ channel: UserCreated })
 *   async create (input: NewUser): Promise<User> { … }
 *
 * }
 * ```
 */
export function Broadcast<T> (args: BroadcastArgs<T>): TypedMethodDecorator<BroadcastMethod<T>> {
  return decorate(buildBroadcast(args))
}

/**
 * @description The function form of `Method.Broadcast`: `Fn.Broadcast(args)(fn)` returns a wrapper of `fn`'s
 * type.
 */
export function BroadcastFn<T> (args: BroadcastArgs<T>): FnDecorator<BroadcastMethod<T>> {
  return decorateFn(buildBroadcast(args))
}

/**
 * @description Calls the method with the data of every message published on `channel`, in this service or another one.
 * Without `group`, every listening process gets each message published while it listens, at most once; with `group`,
 * one process of the group gets it, at least once, and messages published while none runs wait for the next one. A
 * listener handles one message at a time; with `group`, `concurrency` (`1` by default) makes it so many members of the
 * group in this process, each handling one message and acknowledging it once its call settles, so the method is called
 * concurrently and must be safe to; on Redis each member is a consumer of the group with its own loop reading the
 * stream. `concurrency` without `group` throws `TypeFailure`. A rejection is reported to the logger set with
 * `TsFoundation.setLogger` at `error`, as `Method.TryCatch` reports (once, nothing for a canceled issue or one a
 * `TryCatch` under it reported), without the message's data, and is not retried: stack `Method.Retry` under it. The
 * method stays callable as before. With a telemetry hook in its scope, each message is handled in a consumer span named
 * `process <channel>`, continuing the trace the message carries, and records `broadcast.received` before the method
 * runs and `broadcast.handled` once it settles, `ok` or `error` (nothing for a canceled issue).
 *
 * A static method listens from the class's definition; an instance method from each instance's creation: on its
 * own with standard decorators, and only in a class marked `@Class.Active()` with legacy ones
 * (`experimentalDecorators`); without the mark, a legacy instance method does not listen. Listening starts once
 * a bus store is set with `TsFoundation.setStore` and stops with `TsFoundation.dispose(instance)` (the class for a
 * static method) or `TsFoundation.dispose()`.
 *
 * @example
 *
 * ```ts
 * class Mailer {
 *
 *   @Method.BroadcastListener({
 *     channel: UserCreated,
 *     group: 'mailer',
 *   })
 *   @Method.TryCatch({ logging: true })
 *   async welcome (user: User): Promise<void> { … }
 *
 * }
 * ```
 */
export function BroadcastListener<T> (args: BroadcastListenerArgs<T>): TypedMethodDecorator<ListenerMethod<T>> {
  const listener = checkListener(args)

  return startingDecorator(started => listen({
    ...started,
    listener,
  }))
}

/**
 * @description The function form of `Method.BroadcastListener`: `Fn.BroadcastListener(args)(fn)` returns a wrapper
 * of `fn`'s type and name, and `fn` listens until `TsFoundation.dispose(wrapper)`.
 */
export function BroadcastListenerFn<T> (args: BroadcastListenerArgs<T>): FnDecorator<ListenerMethod<T>> {
  const listener = checkListener(args)

  return startingFn(started => listen({
    ...started,
    listener,
  }))
}

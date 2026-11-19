import { StoreFailure, TypeFailure } from '../../exceptions'
import { registerDisposer } from '../../lifecycle/lib/registry'
import {
  scopeOf,
  storeOf,
  TsFoundationScope,
  whenStore,
} from '../../lifecycle/lib/scope'
import { TelemetryCarrier } from '../../lifecycle/lib/types'
import { BusStore, BusUnsubscribe } from '../../stores'
import { fromJson, toJson } from '../../utils'

import { BroadcastChannel, isChannel } from './channel'
import {
  decorate,
  decorateFn,
  Method,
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
  carrierOf,
  recordEvent,
  traced,
} from './telemetry'
import { report } from './try-catch'

const DECORATOR = 'Method.Broadcast'
const LISTENER = 'Method.BroadcastListener'

const LISTENERS: unique symbol = Symbol.for('@ts-foundation/core/broadcast-listeners')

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
  group?: string
  scope: TsFoundationScope
}

/**
 * @description A listener of an instance method under legacy decorators, subscribed per instance by
 * `Class.BroadcastListeners`.
 */
type PendingListener = {
  listener: Listener
  method: Method
}

type Holder = {
  [LISTENERS]?: PendingListener[]
}

type Listen = {
  listener: Listener
  method: Method
  owner: object
  self: unknown
}

type InitializerContext = {
  addInitializer: (initializer: (this: unknown) => void) => void
}

type BusFailure = {
  cause: unknown
  channel: string
  decorator: string
  method: string
  scope: TsFoundationScope
}

const isInitializerContext = (value: unknown): value is InitializerContext =>
  typeof value === 'object' && value !== null && 'addInitializer' in value && typeof value.addInitializer === 'function'

const checkChannel = (decorator: string, channel: unknown): BroadcastChannel<unknown> => {
  if (!isChannel(channel)) {
    throw new TypeFailure({ message: `${ decorator } takes a channel made by Broadcast.channel` })
  }

  return channel
}

const checkListener = (args: BroadcastListenerArgs<unknown> | undefined): Listener => {
  const { channel, group } = args || {}
  const checked = checkChannel(LISTENER, channel)
  const scope = scopeOf(LISTENER, args?.scope)

  if (group === undefined) {
    return {
      channel: checked,
      scope,
    }
  }

  if (typeof group !== 'string' || group === '') {
    throw new TypeFailure({ message: `${ LISTENER } takes a non-empty group` })
  }

  return {
    channel: checked,
    group,
    scope,
  }
}

const reportBusFailure = ({ cause, channel, decorator, method, scope }: BusFailure): void => report({
  entry: undefined,
  issue: new StoreFailure({
    cause,
    message: `${ decorator }({ channel: '${ channel }' }): the bus failed`,
    method,
    sender: decorator,
  }),
  method,
  scope,
  sender: decorator,
})

const busOf = (name: string, scope: TsFoundationScope): BusStore => {
  const bus = storeOf('bus', scope)

  if (!bus) {
    throw new TypeFailure({
      message: `${ DECORATOR }({ channel: '${ name }' }) needs a bus store: set one on the scope '${ scope.name }'`,
    })
  }

  return bus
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

const buildBroadcast = (args: BroadcastArgs<unknown> | undefined): Wrap => {
  const { name } = checkChannel(DECORATOR, args?.channel)
  const foundationScope = scopeOf(DECORATOR, args?.scope)

  return (method, scope) => async call => {
    const bus = busOf(name, foundationScope)
    const result = await method(call)
    const message = toJson<Envelope>({
      channel: name,
      data: result,
      sent_at: new Date().toISOString(),
      trace_context: carrierOf(foundationScope),
    })

    if (message === undefined) {
      throw new TypeFailure({ message: `${ DECORATOR }({ channel: '${ name }' }) publishes results JSON can encode` })
    }

    try {
      await bus.publish({
        channel: name,
        message,
      })
      recordEvent(foundationScope, {
        channel: name,
        decorator: DECORATOR,
        function: scope.functionOf(call.self),
        name: 'broadcast.published',
        scope: foundationScope.name,
      })
    }
    catch (cause) {
      reportBusFailure({
        cause,
        channel: name,
        decorator: DECORATOR,
        method: scope.name,
        scope: foundationScope,
      })
    }

    return result
  }
}

const LISTENING = new WeakSet<object>()

/**
 * @description Subscribes `method` to the listener's channel once a bus store is registered, until
 * `TsFoundation.dispose(owner)`.
 */
const listen = ({ listener, method, owner, self }: Listen): void => {
  const { channel, group, scope } = listener

  let stopped = false
  let unsubscribe: BusUnsubscribe | undefined

  const handler = async (message: string): Promise<void> => {
    const decoded = decode(message)

    if (!decoded) return

    const fn = qualifiedName(self, method.name)
    const { telemetry } = scope

    const handle = async (): Promise<void> => {
      recordEvent(scope, {
        channel: channel.name,
        decorator: LISTENER,
        function: fn,
        name: 'broadcast.received',
        scope: scope.name,
      })

      await method.call(self, decoded.data)
    }

    if (!telemetry) return handle()

    await traced(telemetry, {
      attributes: {},
      function: fn,
      message: {
        carrier: decoded.trace_context,
        channel: channel.name,
      },
      name: `process ${ channel.name }`,
      scope: scope.name,
    }, handle)
  }

  const subscribe = (bus: BusStore): void => {
    void bus
      .subscribe({
        channel: channel.name,
        handler,
        ...group === undefined ? {} : { group },
      })
      .then(
        async stop => {
          if (stopped) await stop()
          else unsubscribe = stop
        },
        (cause: unknown) => reportBusFailure({
          cause,
          channel: channel.name,
          decorator: LISTENER,
          method: method.name,
          scope,
        }),
      )
  }

  const cancel = whenStore('bus', subscribe, scope)

  registerDisposer(owner, async () => {
    stopped = true
    cancel()
    await unsubscribe?.()
  }, scope)
}

const pend = (prototype: object, pending: PendingListener): void => {
  const holder = prototype as Holder

  if (!Object.hasOwn(holder, LISTENERS)) holder[LISTENERS] = []

  holder[LISTENERS]?.push(pending)
}

const pendingOf = (instance: object): PendingListener[] => {
  const found: PendingListener[] = []

  for (let prototype: unknown = Object.getPrototypeOf(instance); prototype !== null; prototype = Object.getPrototypeOf(prototype)) {
    if (Object.hasOwn(prototype as object, LISTENERS)) found.push(...(prototype as Holder)[LISTENERS] ?? [])
  }

  return found
}

/**
 * @description Subscribes the listeners of an instance's methods under legacy decorators, once per instance,
 * through its whole prototype chain.
 */
export const listenPending = (instance: object): void => {
  if (LISTENING.has(instance)) return

  LISTENING.add(instance)

  pendingOf(instance).forEach(({ listener, method }) => listen({
    listener,
    method,
    owner: instance,
    self: instance,
  }))
}

/**
 * @description Publishes what the method resolves to on `channel`, then resolves to it; a rejection publishes
 * nothing. The message is the JSON of `{ channel, data, sent_at }`: a result JSON cannot encode rejects with
 * `TypeFailure`, and a listener gets `data` as JSON gives it back (a `Date` as a string). The call waits for the
 * publish, so messages of one caller keep their order; a failing bus does not fail the call and is reported to
 * the logger set with `TsFoundation.setLogger` as a `StoreFailure`. No bus store registered rejects with
 * `TypeFailure` before the method runs. Async methods only. With a telemetry hook in its scope and a span active,
 * the envelope also carries the span's trace context as `trace_context`.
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
 * @description Calls the method with the data of every message published on `channel`, in this service or
 * another one. Without `group`, every listening process gets each message published while it listens, at most
 * once; with `group`, one process of the group gets it, at least once, and messages published while none runs
 * wait for the next one. A listener handles one message at a time; its rejection is neither reported nor
 * retried, so stack `Method.TryCatch` and `Method.Retry` under it. The method stays callable as before. With a
 * telemetry hook in its scope, each message is handled in a consumer span named `process <channel>`, continuing the
 * trace the message carries.
 *
 * A static method listens from the class's definition; an instance method from each instance's creation: on its
 * own with standard decorators, and only in a class marked `@Class.BroadcastListeners()` with legacy ones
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

  const decorator = (first: unknown, second: unknown, third?: unknown): unknown => {
    if (isInitializerContext(second)) {
      const method = first as Method

      second.addInitializer(function (this: unknown) {
        listen({
          listener,
          method,
          owner: this as object,
          self: this,
        })
      })

      return method
    }

    const descriptor = third as PropertyDescriptor
    const method = descriptor.value as Method

    if (typeof first === 'function') {
      listen({
        listener,
        method,
        owner: first,
        self: first,
      })
    }
    else {
      pend(first as object, {
        listener,
        method,
      })
    }

    return descriptor
  }

  return decorator as TypedMethodDecorator<ListenerMethod<T>>
}

/**
 * @description The function form of `Method.BroadcastListener`: `Fn.BroadcastListener(args)(fn)` returns a wrapper
 * of `fn`'s type and name, and `fn` listens until `TsFoundation.dispose(wrapper)`.
 */
export function BroadcastListenerFn<T> (args: BroadcastListenerArgs<T>): FnDecorator<ListenerMethod<T>> {
  const listener = checkListener(args)

  const wrapFn = (fn: Method): Method => {
    const wrapper = function (this: unknown, ...params: unknown[]): unknown {
      return fn.apply(this, params)
    }

    Object.defineProperty(wrapper, 'name', { value: fn.name })

    listen({
      listener,
      method: fn,
      owner: wrapper,
      self: undefined,
    })

    return wrapper
  }

  return wrapFn as FnDecorator<ListenerMethod<T>>
}

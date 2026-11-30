import { TypeFailure } from '@ts-foundation/core/exceptions'
import {
  BusHandler,
  BusPublishArgs,
  BusStore,
  BusSubscribeArgs,
  BusUnsubscribe,
} from '@ts-foundation/core/stores'

import { RedisClient } from './types'

const ADAPTER = 'RedisBusStore'
const FIELD = 'v'
const BRACES = /[{}]/
const READ_COUNT = 100

/**
 * @description The args of `RedisBusStore`. Both clients stay owned by the application.
 */
export type RedisBusStoreArgs = {

  /**
   * How long a group message stays idle, in milliseconds, before another subscription of the group takes it over.
   *
   * @default 30_000
   */
  claim_ttl_ms?: number

  /**
   * The client the adapter runs its commands on.
   */
  client: RedisClient

  /**
   * The messages each channel's stream is trimmed to, approximately.
   *
   * @default 10_000
   */
  max_length?: number

  /**
   * Holds the channels, outside any store prefix: services sharing a channel use the same one.
   *
   * @default 'broadcast'
   */
  namespace?: string

  /**
   * How often a subscription reads its stream when no publish wakes it, in milliseconds.
   *
   * @default 1_000
   */
  poll_ms?: number

  /**
   * A second client the adapter subscribes with, since a subscribed Redis connection runs nothing else.
   */
  subscriber: RedisClient
}

type StreamEntry = [id: string, fields: string[] | null]

type Waiting = {
  timer: ReturnType<typeof setTimeout>
  wake: () => void
}

/**
 * @description A subscription's loop: `woken` keeps a wake that came while it was busy.
 */
type Member = {
  current?: string
  reading?: Promise<StreamEntry | undefined>
  renewal?: ReturnType<typeof setInterval>
  stopped: boolean
  waiting?: Waiting
  woken?: boolean
}

type GroupRead = {
  consumer: string
  group: string
  stream: string
}

type Wake = () => void

const checkName = (field: string, value: unknown): void => {
  if (typeof value !== 'string' || value === '' || BRACES.test(value)) {
    throw new TypeFailure({ message: `${ ADAPTER } takes a non-empty ${ field } without { or }` })
  }
}

const checkPositive = (field: string, value: unknown): void => {
  if (value !== undefined && !(typeof value === 'number' && value > 0)) {
    throw new TypeFailure({ message: `${ ADAPTER } takes a positive ${ field }` })
  }
}

const settle = (handler: BusHandler, message: string): Promise<void> => Promise
  .resolve()
  .then(() => handler(message))
  .catch(() => undefined)

/**
 * @description The entries of a one-stream `XREAD` / `XREADGROUP` reply: `[[stream, entries]]`, or
 * `[stream, entries]` when the client flattens it as a map; none for an empty reply.
 */
const entriesOf = (reply: unknown): StreamEntry[] => {
  if (!Array.isArray(reply)) return []

  const [first] = reply as unknown[]
  const read = Array.isArray(first) ? first : reply

  return (read as [string, StreamEntry[] | undefined])[1] ?? []
}

const isBusyGroup = (error: unknown): boolean => error instanceof Error && error.message.startsWith('BUSYGROUP')

const valueOf = ([, fields]: StreamEntry): string | undefined => {
  const index = fields?.indexOf(FIELD) ?? -1

  return index < 0 ? undefined : fields?.[index + 1]
}

const wakeOf = (member: Member): Wake => () => {
  if (member.waiting) member.waiting.wake()
  else member.woken = true
}

/**
 * @description A `BusStore` on Redis Streams. A message is appended to the stream `<namespace>:{<channel>}:stream`,
 * trimmed to about `max_length`, and announced with `PUBLISH` on `<namespace>:{<channel>}`, which only wakes the
 * subscriptions: each one reads the stream every `poll_ms` anyway, so a late or lost announcement delays a
 * message by `poll_ms` at most. Without a group, a subscription reads the messages appended after it subscribed,
 * in order (`XREAD`). With a group, a consumer group created from the end of the stream on the group's first
 * subscription hands each message to one subscription: it takes over the group's messages idle for
 * `claim_ttl_ms` (`XAUTOCLAIM`), then reads new ones (`XREADGROUP`), keeps its claim while the handler runs and
 * acknowledges the message once the handler settles; a stopped subscription hands its message back at once.
 * Redis 7.0+.
 *
 * @example
 *
 * ```ts
 * const client = new Redis(process.env.REDIS_URL)
 *
 * TsFoundation.setStore({
 *   bus: new RedisBusStore({
 *     client,
 *     subscriber: client.duplicate(),
 *   }),
 * })
 * ```
 */
export class RedisBusStore implements BusStore {

  private readonly claimTtlMs: number

  private readonly client: RedisClient

  private readonly maxLength: number

  private readonly namespace: string

  private readonly pollMs: number

  private readonly subscriber: RedisClient

  private readonly wakes: Map<string, Set<Wake>> = new Map()

  private receiving = false

  constructor ({
    claim_ttl_ms = 30_000,
    client,
    max_length = 10_000,
    namespace = 'broadcast',
    poll_ms = 1_000,
    subscriber,
  }: RedisBusStoreArgs) {
    checkName('namespace', namespace)
    checkPositive('claim_ttl_ms', claim_ttl_ms)
    checkPositive('max_length', max_length)
    checkPositive('poll_ms', poll_ms)
    this.claimTtlMs = Math.ceil(claim_ttl_ms)
    this.client = client
    this.maxLength = Math.ceil(max_length)
    this.namespace = namespace
    this.pollMs = poll_ms
    this.subscriber = subscriber
  }

  async publish ({ channel, message }: BusPublishArgs): Promise<void> {
    checkName('channel', channel)

    const name = this.channelOf(channel)

    await this.client.call('XADD', `${ name }:stream`, 'MAXLEN', '~', this.maxLength, '*', FIELD, message)
    await this.client.publish(name, '')
  }

  async subscribe ({ channel, group, handler }: BusSubscribeArgs): Promise<BusUnsubscribe> {
    checkName('channel', channel)

    if (group === undefined) return this.listen(this.channelOf(channel), handler)

    checkName('group', group)

    return this.join(this.channelOf(channel), group, handler)
  }

  private channelOf (channel: string): string {
    return `${ this.namespace }:{${ channel }}`
  }

  private receive = (channel: string): void => {
    this.wakes.get(channel)?.forEach(wake => wake())
  }

  private async addWake (name: string, wake: Wake): Promise<void> {
    if (!this.receiving) {
      this.receiving = true
      this.subscriber.on('message', this.receive)
    }

    const known = this.wakes.get(name)

    if (known) {
      known.add(wake)

      return
    }

    this.wakes.set(name, new Set([wake]))
    await this.subscriber.subscribe(name)
  }

  private async removeWake (name: string, wake: Wake): Promise<void> {
    const known = this.wakes.get(name)

    if (!known?.delete(wake) || known.size) return

    this.wakes.delete(name)
    await this.subscriber.unsubscribe(name)
  }

  private async listen (name: string, handler: BusHandler): Promise<BusUnsubscribe> {
    const stream = `${ name }:stream`
    const member: Member = { stopped: false }
    const wake = wakeOf(member)
    const [last] = await this.client.call('XREVRANGE', stream, '+', '-', 'COUNT', 1) as StreamEntry[]

    await this.addWake(name, wake)
    void this.follow(stream, last?.[0] ?? '0-0', member, handler)

    return async () => {
      member.stopped = true
      member.waiting?.wake()
      await this.removeWake(name, wake)
    }
  }

  /**
   * @description Hands a subscription without a group the stream's messages after `after`, one at a time.
   */
  private async follow (stream: string, after: string, member: Member, handler: BusHandler): Promise<void> {
    let last = after

    while (!member.stopped) {
      const entries = await this.client
        .call('XREAD', 'COUNT', READ_COUNT, 'STREAMS', stream, last)
        .then(entriesOf, (): StreamEntry[] => [])

      if (!entries.length) {
        await this.wait(member)
        continue
      }

      for (const entry of entries) {
        if (member.stopped) return

        const value = valueOf(entry)

        last = entry[0]

        if (value !== undefined) await settle(handler, value)
      }
    }
  }

  private async join (name: string, group: string, handler: BusHandler): Promise<BusUnsubscribe> {
    const read: GroupRead = {
      consumer: crypto.randomUUID(),
      group,
      stream: `${ name }:stream`,
    }
    const member: Member = { stopped: false }
    const wake = wakeOf(member)

    try {
      await this.client.call('XGROUP', 'CREATE', read.stream, group, '$', 'MKSTREAM')
    }
    catch (error) {
      if (!isBusyGroup(error)) throw error
    }

    await this.addWake(name, wake)
    void this.consume(read, member, handler)

    return async () => {
      member.stopped = true
      clearInterval(member.renewal)
      member.waiting?.wake()

      if (member.current !== undefined) await this.release(read, member.current)

      await member.reading
      await this.removeWake(name, wake)
    }
  }

  private async consume (read: GroupRead, member: Member, handler: BusHandler): Promise<void> {
    while (!member.stopped) {
      member.reading = this.read(read, member)

      const entry = await member.reading

      delete member.reading

      if (member.stopped) {
        if (entry) await this.release(read, entry[0])
        break
      }

      if (!entry) {
        await this.wait(member)
        continue
      }

      await this.handle(read, member, handler, entry)
    }

    await this.leave(read)
  }

  /**
   * @description The next message for the subscription; one read after it stopped goes back to the group.
   */
  private async read (read: GroupRead, member: Member): Promise<StreamEntry | undefined> {
    const entry = await this.next(read).catch(() => undefined)

    if (!entry || !member.stopped) return entry

    await this.release(read, entry[0])

    return undefined
  }

  /**
   * @description Makes a message the subscription holds idle past `claim_ttl_ms`, so another subscription of the
   * group takes it over at once.
   */
  private async release ({ consumer, group, stream }: GroupRead, id: string): Promise<void> {
    await this.client.call('XCLAIM', stream, group, consumer, 0, id, 'IDLE', this.claimTtlMs, 'JUSTID').catch(() => undefined)
  }

  /**
   * @description Removes the subscription's consumer from the group when it holds no message.
   */
  private async leave ({ consumer, group, stream }: GroupRead): Promise<void> {
    try {
      const pending = await this.client.call('XPENDING', stream, group, '-', '+', 1, consumer) as unknown[]

      if (!pending.length) await this.client.call('XGROUP', 'DELCONSUMER', stream, group, consumer)
    }
    catch {
      // the consumer stays in the group, holding nothing
    }
  }

  private async handle (read: GroupRead, member: Member, handler: BusHandler, entry: StreamEntry): Promise<void> {
    const [id] = entry
    const value = valueOf(entry)

    member.current = id
    member.renewal = setInterval(() => {
      void this.client.call('XCLAIM', read.stream, read.group, read.consumer, 0, id, 'JUSTID').catch(() => undefined)
    }, this.claimTtlMs / 3)

    if (value !== undefined) await settle(handler, value)

    clearInterval(member.renewal)

    if (member.stopped) return

    delete member.current
    await this.client.call('XACK', read.stream, read.group, id).catch(() => undefined)
  }

  /**
   * @description The group's oldest message idle past `claim_ttl_ms`, or else its next new one; messages trimmed
   * from the stream while pending are acknowledged and skipped.
   */
  private async next ({ consumer, group, stream }: GroupRead): Promise<StreamEntry | undefined> {
    const [, claimed, deleted] = await this.client.call(
      'XAUTOCLAIM', stream, group, consumer, this.claimTtlMs, '0-0', 'COUNT', 1,
    ) as [string, StreamEntry[], string[]]

    if (deleted.length) await this.client.call('XACK', stream, group, ...deleted)

    const [taken] = claimed.filter(([, fields]) => fields !== null)

    if (taken) return taken

    const fresh = await this.client.call('XREADGROUP', 'GROUP', group, consumer, 'COUNT', 1, 'STREAMS', stream, '>')

    return entriesOf(fresh)[0]
  }

  private wait (member: Member): Promise<void> {
    if (member.woken) {
      member.woken = false

      return Promise.resolve()
    }

    return new Promise(resolve => {
      const wake = (): void => {
        clearTimeout(member.waiting?.timer)
        delete member.waiting
        resolve()
      }

      member.waiting = {
        timer: setTimeout(wake, this.pollMs),
        wake,
      }
    })
  }

}

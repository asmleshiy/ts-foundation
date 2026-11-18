import {
  BusHandler,
  BusPublishArgs,
  BusStore,
  BusSubscribeArgs,
  BusUnsubscribe,
} from './types'

type Member = {
  current?: string
  handler: BusHandler
}

type Listener = {
  handler: BusHandler
  queue: string[]
  running: boolean
}

type Group = {
  members: Member[]
  next: number
  pending: string[]
}

type Channel = {
  groups: Map<string, Group>
  listeners: Set<Listener>
}

const settle = (handler: BusHandler, message: string): Promise<void> => Promise
  .resolve()
  .then(() => handler(message))
  .catch(() => undefined)

/**
 * @description A `BusStore` in the memory of one process, for tests, local runs and single-process setups. A
 * group's messages go to its subscriptions in turn; a message handed over from a stopped subscription goes first.
 */
export class MemoryBusStore implements BusStore {

  private readonly channels: Map<string, Channel> = new Map()

  async publish ({ channel, message }: BusPublishArgs): Promise<void> {
    const found = this.channels.get(channel)

    if (!found) return

    found.listeners.forEach(listener => {
      listener.queue.push(message)
      void this.pump(listener)
    })

    found.groups.forEach(group => {
      group.pending.push(message)
      this.dispatch(group)
    })
  }

  async subscribe ({ channel, group, handler }: BusSubscribeArgs): Promise<BusUnsubscribe> {
    const found = this.channelOf(channel)

    if (group === undefined) return this.listen(found, handler)

    return this.join(this.groupOf(found, group), handler)
  }

  private channelOf (name: string): Channel {
    const known = this.channels.get(name)

    if (known) return known

    const created: Channel = {
      groups: new Map(),
      listeners: new Set(),
    }

    this.channels.set(name, created)

    return created
  }

  private groupOf (channel: Channel, name: string): Group {
    const known = channel.groups.get(name)

    if (known) return known

    const created: Group = {
      members: [],
      next: 0,
      pending: [],
    }

    channel.groups.set(name, created)

    return created
  }

  private listen (channel: Channel, handler: BusHandler): BusUnsubscribe {
    const listener: Listener = {
      handler,
      queue: [],
      running: false,
    }

    channel.listeners.add(listener)

    return async () => {
      listener.queue.length = 0
      channel.listeners.delete(listener)
    }
  }

  private async pump (listener: Listener): Promise<void> {
    if (listener.running) return

    listener.running = true

    for (let message = listener.queue.shift(); message !== undefined; message = listener.queue.shift()) {
      await settle(listener.handler, message)
    }

    listener.running = false
  }

  private join (group: Group, handler: BusHandler): BusUnsubscribe {
    const member: Member = { handler }

    group.members.push(member)
    this.dispatch(group)

    return async () => {
      const index = group.members.indexOf(member)

      if (index < 0) return

      group.members.splice(index, 1)

      if (member.current !== undefined) group.pending.unshift(member.current)

      delete member.current
      this.dispatch(group)
    }
  }

  private dispatch (group: Group): void {
    const { members, next } = group

    for (let tried = 0; tried < members.length; tried++) {
      const index = (next + tried) % members.length
      const member = members[index]

      if (!member || member.current !== undefined) continue

      const message = group.pending.shift()

      if (message === undefined) return

      member.current = message
      group.next = (index + 1) % members.length

      void settle(member.handler, message).then(() => {
        delete member.current
        this.dispatch(group)
      })
    }
  }

}

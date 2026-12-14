import { TypeFailure } from '../../exceptions'

declare const MESSAGE: unique symbol

/**
 * @description A channel carrying messages of type `T`, made by `Broadcast.channel`.
 */
export type BroadcastChannel<T> = {
  readonly [MESSAGE]?: T
  readonly name: string
}

type BroadcastNamespace = {

  /**
   * @description A channel whose messages are of type `T`, for `Method.Broadcast` and `Method.BroadcastListener`;
   * services sharing a channel use the same `name`, a non-empty string without `{` or `}`, else `TypeFailure`.
   */
  channel: <T>(name: string) => BroadcastChannel<T>
}

/**
 * @description `true` for a channel made by `Broadcast.channel`.
 */
export const isChannel = (value: unknown): value is BroadcastChannel<unknown> =>
  typeof value === 'object' && value !== null && 'name' in value && typeof value.name === 'string'

const channel = <T> (name: string): BroadcastChannel<T> => {
  if (typeof name !== 'string' || name === '' || (/[{}]/).test(name)) {
    throw new TypeFailure({ message: 'Broadcast.channel takes a non-empty name without { or }' })
  }

  return Object.freeze({ name })
}

/**
 * @description Typed channels for `Method.Broadcast` and `Method.BroadcastListener`: `Broadcast.channel<T>(name)`
 * makes a channel whose messages are of type `T`; services sharing a channel use the same name. A name is a
 * non-empty string without `{` or `}`, else `TypeFailure`.
 *
 * @example
 *
 * ```ts
 * export const UserCreated = Broadcast.channel<User>('users.created')
 * ```
 */
export const Broadcast: Readonly<BroadcastNamespace> = Object.freeze({ channel })

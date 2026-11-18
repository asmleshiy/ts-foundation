import { moveDisposers } from '../../lifecycle/lib/registry'

import { listenPending } from './broadcast'

/**
 * @description Checks at compile time that the class's static side implements `T`; does nothing at runtime.
 * Works with `experimentalDecorators` and with standard decorators.
 *
 * @example
 *
 * ```ts
 * type EntityFactory<T> = {
 *   create: () => T
 * }
 *
 * @Class.StaticInterface<EntityFactory<User>>()
 * class User {
 *
 *   static create (): User { … }
 *
 * }
 * ```
 */
export function StaticInterface<T> (): <U extends T> (constructor: U, context?: ClassDecoratorContext) => void {
  return () => undefined
}

type Constructor = new (...args: any[]) => object

/**
 * @description Makes the instance methods marked `Method.BroadcastListener` listen, per instance, from its
 * creation, under legacy decorators (`experimentalDecorators`); with standard decorators they listen on their own
 * and the class is returned unchanged. A legacy class gets a subclass of the same name that subscribes each new
 * instance once, its parent classes' listeners included; `TsFoundation.dispose(instance)` stops them.
 *
 * @example
 *
 * ```ts
 * @Class.BroadcastListeners()
 * class Mailer {
 *
 *   @Method.BroadcastListener({ channel: UserCreated })
 *   async welcome (user: User): Promise<void> { … }
 *
 * }
 * ```
 */
export function BroadcastListeners (): <C extends Constructor> (constructor: C, context?: ClassDecoratorContext) => C {
  return <C extends Constructor> (constructor: C, context?: ClassDecoratorContext): C => {
    if (context) return constructor

    const decorated = class extends constructor {

      constructor (...args: any[]) {
        super(...args)
        listenPending(this)
      }

    }

    Object.defineProperty(decorated, 'name', { value: constructor.name })
    moveDisposers(constructor, decorated)

    return decorated
  }
}

type ClassDecorators = {
  BroadcastListeners: typeof BroadcastListeners
  StaticInterface: typeof StaticInterface
}

/**
 * @description Class decorators.
 */
export const Class: Readonly<ClassDecorators> = Object.freeze({
  BroadcastListeners,
  StaticInterface,
})

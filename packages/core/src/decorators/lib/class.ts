import { moveDisposers } from '../../lifecycle/lib/registry'

import { startPending } from './start'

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
 * @description Starts the instance methods marked `Method.BroadcastListener` or `Method.Interval`, per instance, from
 * its creation, under legacy decorators (`experimentalDecorators`); with standard decorators they start on their own
 * and the class is returned unchanged. A legacy class gets a subclass of the same name that starts each new instance
 * once, its parent classes' methods included; `TsFoundation.dispose(instance)` stops them.
 *
 * @example
 *
 * ```ts
 * @Class.AutoStart()
 * class Mailer {
 *
 *   @Method.BroadcastListener({ channel: UserCreated })
 *   async welcome (user: User): Promise<void> { … }
 *
 *   @Method.Interval({ every_ms: 60_000 })
 *   async flush (): Promise<void> { … }
 *
 * }
 * ```
 */
export function AutoStart (): <C extends Constructor> (constructor: C, context?: ClassDecoratorContext) => C {
  return <C extends Constructor> (constructor: C, context?: ClassDecoratorContext): C => {
    if (context) return constructor

    const decorated = class extends constructor {

      constructor (...args: any[]) {
        super(...args)
        startPending(this)
      }

    }

    Object.defineProperty(decorated, 'name', { value: constructor.name })
    moveDisposers(constructor, decorated)

    return decorated
  }
}

type ClassDecorators = {
  AutoStart: typeof AutoStart
  StaticInterface: typeof StaticInterface
}

/**
 * @description Class decorators.
 */
export const Class: Readonly<ClassDecorators> = Object.freeze({
  AutoStart,
  StaticInterface,
})

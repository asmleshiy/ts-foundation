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
 * @description Makes each instance of the class active from its creation, under legacy decorators
 * (`experimentalDecorators`): its methods marked `Method.BroadcastListener` listen and those marked `Method.Interval`
 * or `Method.Cron` run, until `TsFoundation.dispose(instance)`. A legacy class gets a subclass of the same name that
 * activates each new instance once, its parent classes' methods included. With standard decorators instances are
 * active on their own, and the class is returned unchanged. Only classes with such instance methods need it.
 *
 * @example
 *
 * ```ts
 * @Class.Active()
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
export function Active (): <C extends Constructor> (constructor: C, context?: ClassDecoratorContext) => C {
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

  /**
   * @description Makes each instance of the class active from its creation, under legacy decorators. See
   * {@link Active}.
   */
  Active: typeof Active

  /**
   * @description Checks at compile time that the class's static side implements `T`; does nothing at runtime. See
   * {@link StaticInterface}.
   */
  StaticInterface: typeof StaticInterface

}

/**
 * @description Class decorators.
 */
export const Class: Readonly<ClassDecorators> = Object.freeze({
  Active,
  StaticInterface,
})

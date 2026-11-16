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

type ClassDecorators = {
  StaticInterface: typeof StaticInterface
}

/**
 * @description Class decorators.
 */
export const Class: Readonly<ClassDecorators> = Object.freeze({
  StaticInterface,
})

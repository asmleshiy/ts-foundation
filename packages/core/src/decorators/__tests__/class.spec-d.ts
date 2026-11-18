import { describe, expectTypeOf, it } from 'vitest'

import { Class } from '..'

type Factory = {
  create: () => object
}

declare const context: ClassDecoratorContext

describe('Class.StaticInterface', () => {

  it('should accept a class whose static side implements the interface', () => {
    @Class.StaticInterface<Factory>()
    class Entity {

      static create (): Entity {
        return new Entity()
      }

    }

    expectTypeOf(Class.StaticInterface<Factory>()).toBeCallableWith(Entity, context)
  })

  it('should reject a class whose static side does not', () => {
    // @ts-expect-error create is missing
    @Class.StaticInterface<Factory>()
    class Entity {}

    expectTypeOf(Entity).toBeConstructibleWith()
  })

})

describe('Class.BroadcastListeners', () => {

  it('should return the class with its own type', () => {
    class Mailer {

      constructor (readonly sender: string) {}

    }

    expectTypeOf(Class.BroadcastListeners()(Mailer)).toEqualTypeOf<typeof Mailer>()
  })

})

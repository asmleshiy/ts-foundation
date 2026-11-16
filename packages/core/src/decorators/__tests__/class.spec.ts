import { faker } from '@faker-js/faker'
import { describe, expect, it } from 'vitest'

import { Class } from '..'

type Factory = {
  create: (id: string) => { id: string }
}

describe('Class.StaticInterface', () => {

  @Class.StaticInterface<Factory>()
  class Entity {

    constructor (readonly id: string) {}

    static create (id: string): Entity {
      return new Entity(id)
    }

  }

  it('should leave the class unchanged', () => {
    // Given:
    const id = faker.string.uuid()

    // When:
    const sut = Entity.create(id)

    // Then:
    expect(sut).toBeInstanceOf(Entity)
    expect(sut.id).toBe(id)
    expect(Entity.name).toBe('Entity')
  })

  it('should return undefined', () => {
    expect(Class.StaticInterface<Factory>()(Entity)).toBeUndefined()
  })

})

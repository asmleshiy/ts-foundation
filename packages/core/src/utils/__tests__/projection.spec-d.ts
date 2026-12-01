import { describe, expectTypeOf, it } from 'vitest'

import { omit, pick } from '..'

type User = { id: number, name?: string, save: () => void }

declare const user: User

describe('pick', () => {

  it('should type the result as Pick of the named keys', () => {
    expectTypeOf(pick(user, ['id', 'save'])).toEqualTypeOf<Pick<User, 'id' | 'save'>>()
  })

  it('should NOT accept a key the type lacks', () => {
    // @ts-expect-error: 'nope' is not a key of User
    pick(user, ['nope'])
  })

})

describe('omit', () => {

  it('should type the result as Omit of the named keys', () => {
    expectTypeOf(omit(user, ['save'])).toEqualTypeOf<Omit<User, 'save'>>()
  })

  it('should NOT accept a key the type lacks', () => {
    // @ts-expect-error: 'nope' is not a key of User
    omit(user, ['nope'])
  })

})

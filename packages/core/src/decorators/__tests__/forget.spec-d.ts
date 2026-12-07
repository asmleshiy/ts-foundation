import { describe, expectTypeOf, it } from 'vitest'

import { Fn, Method } from '..'

describe('Method.forget', () => {

  it('should take a shared key or a name, with an optional id', () => {
    expectTypeOf(Method.forget).toBeCallableWith({ shared: 'target.find' })
    expectTypeOf(Method.forget).toBeCallableWith({
      id: 'a',
      name: 'target.find',
    })
    expectTypeOf(Fn.forget).toBeCallableWith({ name: 'target.find' })
  })

  it('should NOT take both', () => {
    // @ts-expect-error a cache is forgotten by shared or by name
    void Method.forget({
      name: 'target.find',
      shared: 'target.find',
    })

    expectTypeOf(Method.forget).returns.resolves.toBeVoid()
  })

})

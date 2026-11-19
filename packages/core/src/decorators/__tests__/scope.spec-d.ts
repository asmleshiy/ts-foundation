import { describe, expectTypeOf, it } from 'vitest'

import {
  Fn,
  Method,
  OnceDecorator,
} from '..'
import { TsFoundation } from '../../lifecycle'

const billing = TsFoundation.newScope({ name: 'billing' })

describe('the scope option', () => {

  it('should bind Method and Fn with their own types', () => {
    expectTypeOf(billing.Method).toEqualTypeOf<typeof Method>()
    expectTypeOf(billing.Fn).toEqualTypeOf<typeof Fn>()
  })

  it('should take a scope alongside a decorator\'s args', () => {
    expectTypeOf(Method.Instance).toBeCallableWith({
      scope: billing,
      shared: 'billing.rates',
      ttl_ms: 1_000,
    })
    expectTypeOf(Method.Once({ scope: billing })).toEqualTypeOf<OnceDecorator>()
  })

  it('should reject a value that is not a scope', () => {
    // @ts-expect-error a scope comes from TsFoundation.newScope
    Method.Retry({ scope: { name: 'billing' } })

    expectTypeOf(Method.Retry).toBeCallableWith({ scope: billing })
  })

})

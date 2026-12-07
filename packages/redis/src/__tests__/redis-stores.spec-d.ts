import { TsFoundationStores } from '@ts-foundation/core/lifecycle'
import { describe, expectTypeOf, it } from 'vitest'

import { RedisStores, redisStores } from '..'

describe(redisStores.name, () => {

  it('should fit TsFoundation.setStore', () => {
    expectTypeOf<RedisStores>().toExtend<TsFoundationStores>()
  })

})

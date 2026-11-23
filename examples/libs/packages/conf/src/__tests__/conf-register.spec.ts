import { Config } from '@ts-foundation/config'
import { Field } from '@ts-foundation/schema'
import { describe, expect, it } from 'vitest'

import { ConfRegister } from '..'

class WellNamedConfig {

  @Field.String({ alias: 'SOME_KEY' })
  key: string

  @Field.String({
    alias: 'S3_BUCKET',
    optional: true,
  })
  bucket?: string

}

describe('ConfRegister.fromClass', () => {

  describe('when a class is registered', () => {

    it('should register it with Config', () => {
      // When:
      ConfRegister.fromClass({
        of: WellNamedConfig,
        token: Symbol('well-named-config'),
      })

      // Then:
      expect(Config
        .variables()
        .map(({ key }) => key)).toEqual(expect.arrayContaining(['S3_BUCKET', 'SOME_KEY']))
    })

  })

})

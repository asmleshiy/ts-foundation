import { TypeFailure } from '@ts-foundation/core/exceptions'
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

class MisnamedConfig {

  @Field.String({ alias: 'some-key' })
  dashed: string

  @Field.String({ alias: 'SOME_camelKey' })
  camel: string

  @Field.String({ alias: 'SOME__KEY' })
  doubled: string

  @Field.String({ alias: '_SOME_KEY' })
  leading: string

  @Field.String({ alias: '1_SOME_KEY' })
  digit: string

  @Field.String({ alias: 'SOME_GOOD_KEY' })
  good: string

}

describe('ConfRegister.fromClass', () => {

  describe('when the class names its variables in upper snake case', () => {

    it('should register it', () => {
      // When:
      const register = (): unknown => ConfRegister.fromClass({
        of: WellNamedConfig,
        token: Symbol('well-named-config'),
      })

      // Then:
      expect(register).not.toThrow()
    })

  })

  describe('when the class misnames a variable', () => {

    it('should throw TypeFailure naming every misnamed variable', () => {
      // When:
      const register = (): unknown => ConfRegister.fromClass({
        of: MisnamedConfig,
        token: Symbol('misnamed-config'),
      })

      // Then:
      expect(register).toThrow(TypeFailure)
      expect(register).toThrow(
        'MisnamedConfig must name its variables in UPPER_SNAKE_CASE: _SOME_KEY, 1_SOME_KEY, SOME__KEY, SOME_camelKey, some-key',
      )
    })

  })

})

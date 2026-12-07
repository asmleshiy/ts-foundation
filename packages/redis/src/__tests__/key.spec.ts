import { faker } from '@faker-js/faker'
import { TypeFailure } from '@ts-foundation/core/exceptions'
import { describe, expect, it } from 'vitest'

import { checkPrefix, redisKey } from '../lib/key'

const PREFIX = 'billing:'

describe(redisKey.name, () => {

  describe('when the key has no id', () => {

    it('should tag the name and append the kind', () => {
      expect(redisKey(PREFIX, 'lock', { name: 'accounts.sync' })).toBe('billing:{accounts.sync}:lock')
    })

  })

  describe('when the key has an id', () => {

    it('should append the id', () => {
      // Given:
      const id = faker.string.alphanumeric(12)

      // When:
      const sut = redisKey(PREFIX, 'cache', {
        id,
        name: 'accounts.find',
      })

      // Then:
      expect(sut).toBe(`billing:{accounts.find}:cache:${ id }`)
    })

    it('should keep an empty id apart from a missing one', () => {
      // When:
      const sut = redisKey(PREFIX, 'cache', {
        id: '',
        name: 'accounts.find',
      })

      // Then:
      expect(sut).not.toBe(redisKey(PREFIX, 'cache', { name: 'accounts.find' }))
    })

  })

  describe('when the name is invalid', () => {

    it.each(['', 'accounts{find', 'accounts}find'])('should throw TypeFailure for \'%s\'', name => {
      expect(() => redisKey(PREFIX, 'rate', { name })).toThrow(TypeFailure)
    })

  })

})

describe(checkPrefix.name, () => {

  it.each(['billing:', 'app'])('should accept \'%s\'', prefix => {
    expect(() => checkPrefix('RedisCacheStore', prefix)).not.toThrow()
  })

  it.each<[string, unknown]>([
    ['an empty prefix', ''],
    ['a prefix with {', 'app{'],
    ['a prefix with }', 'app}'],
    ['a prefix that is not a string', undefined],
  ])('should throw TypeFailure for %s', (_name, prefix) => {
    expect(() => checkPrefix('RedisCacheStore', prefix)).toThrow(TypeFailure)
  })

})

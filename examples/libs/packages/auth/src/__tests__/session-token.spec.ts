import { faker } from '@faker-js/faker'
import { describe, expect, it } from 'vitest'

import { sessionTokenOf } from '../features/session'

describe(sessionTokenOf.name, () => {

  const token = faker.string.alphanumeric(43)

  describe('when the header is a bearer', () => {

    it.each([
      `Bearer ${ token }`,
      `bearer ${ token }`,
      `Bearer   ${ token }  `,
    ])('should return the token of "%s"', header => {
      expect(sessionTokenOf(header)).toBe(token)
    })

  })

  describe('when the header is not a bearer of one token', () => {

    it.each<[string, string | string[] | undefined]>([
      ['a missing header', undefined],
      ['another scheme', `Basic ${ token }`],
      ['a bearer without a token', 'Bearer '],
      ['a bearer of two tokens', `Bearer ${ token } ${ token }`],
      ['a repeated header', [`Bearer ${ token }`, `Bearer ${ token }`]],
    ])('should return undefined for %s', (_name, header) => {
      expect(sessionTokenOf(header)).toBeUndefined()
    })

  })

})

import { describe, expect, it } from 'vitest'

import { Field, Schema, SECRET_MASK } from '..'

class Credentials {

  @Field.String()
  login: string

  @Field.String({ secret: true })
  token: string

  @Field.String({ hidden: true })
  internal: string

}

class Account {

  @Field.String()
  name: string

  @Field.String({ secret: true })
  password: string

  @Field.Int({ secret: true })
  pin: number

  @Field.Int({
    nullable: true,
    secret: true,
  })
  backup_pin: number | null

  @Field.String({
    alias: 'apiKey',
    secret: true,
  })
  api_key: string

  @Field.String({ hidden: true })
  note: string

  @Field.Object({ of: Credentials })
  credentials: Credentials

  @Field.Array({ of: Credentials })
  history: Credentials[]

  @Field.Array({ of: Field.String({ secret: true }) })
  keys: string[]

  @Field.Record({ of: Credentials })
  by_service: Record<string, Credentials>

  @Field.Json({ of: Credentials })
  packed: Credentials

  @Field.Object({
    of: Credentials,
    secret: true,
  })
  vault: Credentials

}

const credentials = {
  internal: 'some internal',
  login: 'some login',
  token: 'some token',
}

const account = (): Account => Schema.parse({
  of: Account,
  value: {
    apiKey: 'some key',
    backup_pin: null,
    by_service: { mail: credentials },
    credentials,
    history: [credentials],
    keys: ['first key', 'second key'],
    name: 'some name',
    note: 'some note',
    packed: JSON.stringify(credentials),
    password: 'some password',
    pin: 1234,
    vault: credentials,
  },
})

const masked = {
  login: 'some login',
  token: SECRET_MASK,
}

describe('Schema.encode options', () => {

  describe('happy path', () => {

    describe('when no option is given', () => {

      it('should write every value as it is', () => {
        // When:
        const encoded = Schema.encode({ value: account() })

        // Then:
        expect(encoded).toEqual(expect.objectContaining({
          apiKey: 'some key',
          credentials,
          note: 'some note',
          password: 'some password',
          pin: 1234,
        }))
      })

    })

    describe('when mask_secrets is given', () => {

      it('should write every secret value as the mask, under its alias, at any depth', () => {
        // When:
        const encoded = Schema.encode({
          mask_secrets: true,
          value: account(),
        })

        // Then:
        expect(encoded).toEqual({
          apiKey: SECRET_MASK,
          backup_pin: null,
          by_service: {
            mail: {
              ...masked,
              internal: 'some internal',
            },
          },
          credentials: {
            ...masked,
            internal: 'some internal',
          },
          history: [
            {
              ...masked,
              internal: 'some internal',
            },
          ],
          keys: [SECRET_MASK, SECRET_MASK],
          name: 'some name',
          note: 'some note',
          packed: JSON.stringify({
            ...masked,
            internal: 'some internal',
          }),
          password: SECRET_MASK,
          pin: SECRET_MASK,
          vault: SECRET_MASK,
        })
      })

      it('should mask with eight asterisks', () => {
        // Then:
        expect(SECRET_MASK).toBe('********')
      })

    })

    describe('when omit_hidden is given', () => {

      it('should leave every hidden field out, at any depth', () => {
        // When:
        const encoded = Schema.encode({
          omit_hidden: true,
          value: account(),
        })

        // Then:
        expect(encoded).not.toHaveProperty('note')
        expect(encoded.credentials).toEqual({
          login: 'some login',
          token: 'some token',
        })
        expect(encoded.history).toEqual([
          {
            login: 'some login',
            token: 'some token',
          },
        ])
        expect(encoded.by_service).toEqual({
          mail: {
            login: 'some login',
            token: 'some token',
          },
        })
        expect(JSON.parse(encoded.packed as string)).toEqual({
          login: 'some login',
          token: 'some token',
        })
      })

    })

    describe('when both are given', () => {

      it('should mask secrets and leave hidden fields out', () => {
        // When:
        const encoded = Schema.encode({
          mask_secrets: true,
          omit_hidden: true,
          value: account(),
        })

        // Then:
        expect(encoded).not.toHaveProperty('note')
        expect(encoded.credentials).toEqual(masked)
        expect(encoded.password).toBe(SECRET_MASK)
      })

    })

  })

  describe('edge cases', () => {

    describe('when a secret value is null', () => {

      it('should keep it null', () => {
        // When:
        const encoded = Schema.encode({
          mask_secrets: true,
          value: account(),
        })

        // Then:
        expect(encoded.backup_pin).toBeNull()
      })

    })

    describe('when a serializer encodes', () => {

      it('should write every value as it is', () => {
        // When:
        const encoded = Schema
          .serializer({ of: Account })
          .encode(account())

        // Then:
        expect(encoded).toEqual(expect.objectContaining({
          note: 'some note',
          password: 'some password',
        }))
      })

    })

  })

})

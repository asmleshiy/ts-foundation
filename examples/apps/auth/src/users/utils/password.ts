import type { BinaryLike, ScryptOptions } from 'node:crypto'
import {
  randomBytes,
  scrypt,
  timingSafeEqual,
} from 'node:crypto'

import { Fn } from '@ts-foundation/core/decorators'

const SCHEME = 'scrypt' as const
const KEY_LENGTH = 64 as const
const SALT_LENGTH = 16 as const

const OPTIONS: ScryptOptions = Object.freeze({
  N: 16_384,
  p: 1,
  r: 8,
})

const derive = (password: string, salt: BinaryLike): Promise<Buffer> => new Promise((resolve, reject) => {
  scrypt(password, salt, KEY_LENGTH, OPTIONS, (error, key) => {
    if (error) reject(error)
    else resolve(key)
  })
})

/**
 * @description The scrypt hash of a password with a random salt, as `scrypt$<salt>$<hash>` in base64url.
 */
export const hashPassword = async (password: string): Promise<string> => {
  const salt = randomBytes(SALT_LENGTH)
  const key = await derive(password, salt)

  return [SCHEME, salt.toString('base64url'), key.toString('base64url')].join('$')
}

/**
 * @description Whether `password` matches a hash of `hashPassword`, compared in constant time; `false` for a hash of
 * another form.
 */
export const verifyPassword = async (password: string, hash: string): Promise<boolean> => {
  const [scheme, salt, expected] = hash.split('$')

  if (scheme !== SCHEME || !salt || !expected) return false

  const wanted = Buffer.from(expected, 'base64url')
  const key = await derive(password, Buffer.from(salt, 'base64url'))

  return key.length === wanted.length && timingSafeEqual(key, wanted)
}

/**
 * @description The hash a login checks a password against when the email is unknown, made once: the answer then takes
 * as long as for a known email, so its time does not tell them apart.
 */
export const dummyPasswordHash = Fn.Instance()(async (): Promise<string> =>
  hashPassword(randomBytes(SALT_LENGTH).toString('base64url')),
)

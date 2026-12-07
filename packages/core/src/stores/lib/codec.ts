import { fromJson, toJson } from '../../utils'

type Envelope = {
  value?: unknown
}

export type Decoded = {
  value: unknown
}

/**
 * @description A value as stored: JSON inside an envelope, so `undefined` survives; `undefined` when JSON
 * cannot encode it (`BigInt`, a circular object).
 */
export const encodeValue = (value: unknown): string | undefined => toJson<Envelope>({ value })

/**
 * @description A stored value back, wrapped so a stored `undefined` differs from a miss; `undefined` when the
 * text is not an envelope.
 */
export const decodeValue = (encoded: string): Decoded | undefined => {
  const envelope = fromJson<unknown>(encoded)

  if (typeof envelope !== 'object' || envelope === null || Array.isArray(envelope)) return undefined

  return { value: (envelope as Envelope).value }
}

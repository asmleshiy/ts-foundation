import { tokenHashOf } from '../../../utils/token-hash'

/**
 * @description The SHA-256 of a key, hex: `tokenHashOf` under the name the key code reads.
 */
export const apiKeyHashOf = tokenHashOf

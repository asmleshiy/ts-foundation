import { Enum, ObjectValues } from '@ts-foundation/core/types'

/**
 * @description The roles a caller holds, highest first: an owner manages every key, an admin the editor and viewer
 * keys, an editor writes, a viewer reads.
 */
export const AuthRole = Object.freeze({
  Owner: 'owner',
  Admin: 'admin',
  Editor: 'editor',
  Viewer: 'viewer',
} as const satisfies Enum<string>)

export type AuthRole = ObjectValues<typeof AuthRole>

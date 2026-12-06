import type { ApiKeyIssueArgs, ApiKeyIssued } from '../types/api-keys.types'

/**
 * @description The API keys as the app's scripts reach them.
 */
export interface ApiKeysService {

  /**
   * @description Creates a key without a caller, so without the role check of the route, owned by `user_id`.
   */
  issue (args: ApiKeyIssueArgs): Promise<ApiKeyIssued | never>

  /**
   * @description The user owning a key; `undefined` for an unknown key.
   */
  ownerOf (id: string): Promise<string | undefined | never>

  /**
   * @description Revokes every key of a user, each dropped from every process's cache, so all are refused at once.
   */
  revokeOwnedBy (user_id: string): Promise<void | never>
}

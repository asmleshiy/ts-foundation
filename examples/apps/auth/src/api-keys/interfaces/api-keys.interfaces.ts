import type { ApiKeyIssueArgs, ApiKeyIssued } from '../types/api-keys.types'

/**
 * @description The API keys as the app's scripts reach them.
 */
export interface ApiKeysService {

  /**
   * @description Creates a key without a caller, so without the role check of the route: the first owner's.
   */
  issue (args: ApiKeyIssueArgs): Promise<ApiKeyIssued | never>
}

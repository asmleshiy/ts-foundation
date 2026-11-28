import type { AuthCaller } from '@packages/auth'

import type { AuthClientMeArgs } from '../types/auth-client.types'

/**
 * @description The API of `auth`. Each call takes at most 2 seconds and is tried again twice when `auth` is
 * unreachable, answers 502, 503 or 504, or times out; any other non-2xx status throws its failure (401 →
 * `Http401UnauthorizedFailure`, 429 → `Http429TooManyRequestsFailure`).
 */
export interface AuthClientService {
  me (args: AuthClientMeArgs): Promise<AuthCaller | never>
}

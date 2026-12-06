import type { AuthPrincipal } from '@packages/auth'

import type { AuthClientMeArgs } from '../types/auth-client.types'

/**
 * @description The API of `auth`. Each call takes at most 2 seconds and is tried again twice when `auth` is
 * unreachable, answers 408, 503 or 504, or times out. A 429 limits the client, so it throws `OperationThrottledIssue`
 * (429) at once; any other non-2xx status throws `UpstreamFailure`, the status of `auth` in `args.status` (401 for an
 * unknown or revoked key, or an unknown, expired or revoked access token).
 */
export interface AuthClientService {
  me (args: AuthClientMeArgs): Promise<AuthPrincipal | never>
}

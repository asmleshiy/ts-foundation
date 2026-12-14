import { Injectable, Logger } from '@nestjs/common'
import { Class, Method } from '@ts-foundation/core/decorators'

import type { SessionSignedInMessage } from '../../sessions'
import { SESSION_SIGNED_IN } from '../../sessions'
import type { UserCreatedMessage } from '../../users'
import { USER_CREATED } from '../../users'
import { AUDIT_GROUP } from '../const/audit.const'

/**
 * @description Writes an audit line at `info` for each user created and each login, one process of the app per event.
 */
@Injectable()
@Class.Active()
export class AuditProvider {

  private readonly logger = new Logger(AuditProvider.name)

  @Method.BroadcastListener({
    channel: SESSION_SIGNED_IN,
    group: AUDIT_GROUP,
  })
  private signedIn ({
    id: user_id,
    ip,
    session_id,
  }: SessionSignedInMessage): void {
    this.logger.log('A user logged in', { ip, session_id, user_id })
  }

  @Method.BroadcastListener({
    channel: USER_CREATED,
    group: AUDIT_GROUP,
  })
  private userCreated ({
    created_by,
    id: user_id,
    role,
  }: UserCreatedMessage): void {
    this.logger.log('A user was created', { created_by, role, user_id })
  }

}

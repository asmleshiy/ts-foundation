import { Inject, Injectable } from '@nestjs/common'
import type { DebugService } from '@packages/debug'
import { DEBUG_SERVICE } from '@packages/debug'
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

  constructor (
    @Inject(DEBUG_SERVICE)
    private readonly debugService: DebugService,
  ) {}

  @Method.BroadcastListener({
    channel: SESSION_SIGNED_IN,
    group: AUDIT_GROUP,
  })
  private signedIn ({
    id: user_id,
    ip,
    session_id,
  }: SessionSignedInMessage): void {
    this.debugService
      .info({
        sender: AuditProvider.name,
        method: this.signedIn.name,
        message: 'A user logged in',
        args: { ip, session_id, user_id },
      })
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
    this.debugService
      .info({
        sender: AuditProvider.name,
        method: this.userCreated.name,
        message: 'A user was created',
        args: { created_by, role, user_id },
      })
  }

}

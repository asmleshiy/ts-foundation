/**
 * @description The sessions as the app's other features reach them.
 */
export interface SessionsService {

  /**
   * @description Revokes every session of a user, each dropped from every process's cache, so all are refused at once.
   */
  revokeOwnedBy (user_id: string): Promise<void | never>
}

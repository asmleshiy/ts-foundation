import type { UserIssueArgs, UserIssued } from '../types/users.types'

/**
 * @description The users as the app's scripts reach them.
 */
export interface UsersService {

  /**
   * @description The user of an email, lowercased and trimmed first; `undefined` for none.
   */
  findByEmail (email: string): Promise<UserIssued | undefined | never>

  /**
   * @description Creates a user without a caller, so without the role check of the route: the first owner's.
   */
  issue (args: UserIssueArgs): Promise<UserIssued | never>
}

import { Field } from '@ts-foundation/schema'

/**
 * Not `secret` fields: this answer is the only one showing the tokens, and a secret field would be masked.
 */
export class SessionTokensResponseDto {

  @Field.Date({ description: 'When the access token expires, 15 minutes on' })
  access_expires_at: Date

  @Field.String({ description: 'The access token, st_…; send it as Authorization: Bearer' })
  access_token: string

  @Field.Date({ description: 'When the refresh token expires, 30 days on, and the session with it' })
  expires_at: Date

  @Field.String({ description: 'The refresh token, rt_…; send it to POST /auth/refresh for a new pair' })
  refresh_token: string

}

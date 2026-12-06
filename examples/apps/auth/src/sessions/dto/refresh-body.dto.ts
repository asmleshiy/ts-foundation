import { Field } from '@ts-foundation/schema'

export class RefreshBodyDto {

  @Field.String({
    description: 'The refresh token of the session, rt_…',
    max: 200,
    min: 1,
    secret: true,
  })
  refresh_token: string

}

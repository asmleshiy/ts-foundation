import { describe, expectTypeOf, it } from 'vitest'

import { Field, FieldInput } from '..'

declare const dateOfSession: ClassFieldDecoratorContext<Session, Date | undefined>

class Session {

  @Field.String({
    alias: 'user_role',
    optional: true,
  })
  role?: string

  @Field.Date({
    alias: 'other_date',
    optional: true,
    when: q => q.role !== undefined && q.last_used_at !== undefined,
  })
  last_used_at?: Date

  @Field.Date({
    optional: true,
    // @ts-expect-error no field named aaaa
    when: q => q.aaaa !== undefined,
  })
  typo?: Date

  @Field.Date({
    optional: true,
    // @ts-expect-error an alias is no property name
    when: q => q.user_role !== undefined,
  })
  aliased?: Date

  @Field.String({
    // @ts-expect-error no field named aaaa
    check: (_value, q) => q.aaaa !== undefined,
    optional: true,
  })
  checked?: string

  @Field.Array({
    of: Field.Int({ when: q => q.anything !== undefined }),
    optional: true,
  })
  elements?: number[]

  describe (): string {
    return String(this.role)
  }

}

describe('FieldInput', () => {

  it('should key the input by the class\'s fields, values unknown', () => {
    expectTypeOf<FieldInput<Session>>().toEqualTypeOf<{
      readonly aliased?: unknown
      readonly checked?: unknown
      readonly elements?: unknown
      readonly last_used_at?: unknown
      readonly role?: unknown
      readonly typo?: unknown
    }>()
  })

  it('should leave the methods out', () => {
    expectTypeOf<FieldInput<Session>>().not.toHaveProperty('describe')
  })

  it('should take any key with no class', () => {
    expectTypeOf<FieldInput>().toEqualTypeOf<Readonly<Record<string, unknown>>>()
  })

})

describe('Field', () => {

  it('should carry the class in the standard form', () => {
    expectTypeOf(Field.Date<Session>({ when: q => q.role !== undefined })).toBeCallableWith(undefined, dateOfSession)
  })

})

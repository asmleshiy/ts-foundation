import { FieldDecorator, Schema, SchemaResult } from '..'

export type Holder = {
  value?: unknown
}

/**
 * @description A class with one field, `value`, declared by `field` in its legacy form.
 */
export const holderOf = (field: FieldDecorator<any>): new () => Holder => {
  class FieldHolder {

    value?: unknown

  }

  field(FieldHolder.prototype, 'value')

  return FieldHolder
}

/**
 * @description The result of parsing `{ value: input }` against a class holding `field`.
 */
export const parsed = (field: FieldDecorator<any>, input: unknown): SchemaResult<Holder> => Schema.safeParse({
  of: holderOf(field),
  value: { value: input },
})

import { describe, expectTypeOf, it } from 'vitest'

import {
  Checkbox,
  Combine,
  DeepPartial,
  Difference,
  Extend,
  Intersection,
  IntRange,
  Merge,
  Mutable,
  ObjectKeys,
  ObjectValues,
  Override,
  Select,
  Subtract,
} from '..'

type Entity = {
  created_at: Date
  id: number
}

type User = {
  email: string
  login: string
  password: string
}

type UserEntity = Combine<
  & Entity
  & User
>

describe('Combine', () => {

  it('should flatten an intersection into one object type', () => {
    expectTypeOf<UserEntity>().toEqualTypeOf<{
      created_at: Date
      email: string
      id: number
      login: string
      password: string
    }>()
  })

  it('should collapse conflicting field types into their intersection', () => {
    expectTypeOf<Combine<
      & { id: number }
      & { id: string }
    >>().toEqualTypeOf<{ id: never }>()
  })

})

describe('Select', () => {

  it('should keep only the selected fields', () => {
    expectTypeOf<Select<{ login: unknown, password: unknown }, User>>().toEqualTypeOf<{
      login: string
      password: string
    }>()
  })

})

describe('Subtract', () => {

  it('should drop the subtracted fields', () => {
    expectTypeOf<Subtract<{ email: unknown }, User>>().toEqualTypeOf<{
      login: string
      password: string
    }>()
  })

})

describe('Override', () => {

  it('should replace the types of existing fields', () => {
    expectTypeOf<Override<{ created_at: number }, Entity>>().toEqualTypeOf<{
      created_at: number
      id: number
    }>()
  })

})

describe('Extend', () => {

  it('should replace existing fields and add new ones', () => {
    expectTypeOf<Extend<{ created_at: number, deleted_at: number }, Entity>>().toEqualTypeOf<{
      created_at: number
      deleted_at: number
      id: number
    }>()
  })

})

describe('Difference / Intersection / Merge', () => {

  type A = { a: string, shared: number }
  type B = { b: boolean, shared: string }

  it('should keep only the non-shared fields in Difference', () => {
    expectTypeOf<Difference<A, B>>().toEqualTypeOf<{ a: string, b: boolean }>()
  })

  it('should keep only the shared fields, typed from the second, in Intersection', () => {
    expectTypeOf<Intersection<A, B>>().toEqualTypeOf<{ shared: string }>()
  })

  it('should merge both with the second winning on shared fields', () => {
    expectTypeOf<Merge<A, B>>().toEqualTypeOf<{ a: string, b: boolean, shared: string }>()
  })

})

describe('Checkbox', () => {

  type Flags = { a: number, b: string }

  it('should accept any non-empty subset of the fields', () => {
    expectTypeOf<{ a: number }>().toExtend<Checkbox<Flags>>()
    expectTypeOf<{ a: number, b: string }>().toExtend<Checkbox<Flags>>()
  })

  it('should NOT accept an empty object', () => {
    expectTypeOf<{}>().not.toExtend<Checkbox<Flags>>()
  })

})

describe('object helpers', () => {

  type Model = {
    id: number
    name: string
    save: () => void
  }

  it('should list only non-function keys in ObjectKeys', () => {
    expectTypeOf<ObjectKeys<Model>>().toEqualTypeOf<'id' | 'name'>()
  })

  it('should list only non-function value types in ObjectValues', () => {
    expectTypeOf<ObjectValues<{ a: 1, b: 'x' }>>().toEqualTypeOf<1 | 'x'>()
  })

  it('should strip readonly in Mutable', () => {
    expectTypeOf<Mutable<{ readonly id: number }>>().toEqualTypeOf<{ id: number }>()
  })

  it('should make nested fields optional in DeepPartial', () => {
    expectTypeOf<DeepPartial<{ nested: { id: number } }>>().toEqualTypeOf<{ nested?: { id?: number } }>()
  })

  it('should enumerate integers in IntRange', () => {
    expectTypeOf<IntRange<2, 5>>().toEqualTypeOf<2 | 3 | 4>()
  })

})

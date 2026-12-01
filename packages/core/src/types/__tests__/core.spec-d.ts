import { describe, expectTypeOf, it } from 'vitest'

import {
  Blueprint,
  Checkbox,
  Combine,
  DeepPartial,
  DeepReadonly,
  Dictionary,
  Difference,
  Enum,
  ExcludeExact,
  Extend,
  ExtractExact,
  Falsy,
  Intersection,
  IntRange,
  KeysSelector,
  Malformed,
  Merge,
  Mutable,
  Nil,
  ObjectKeys,
  ObjectValues,
  Override,
  PickRest,
  Reflect,
  Select,
  Subtract,
  Toggle,
  TypeOmit,
  TypePicker,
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

type Model = {
  id: number
  name: string
  save: () => void
}

type A = { a: string, shared: number }
type B = { b: boolean, shared: string }

describe('Nil', () => {

  it('should be null or undefined', () => {
    expectTypeOf<Nil>().toEqualTypeOf<null | undefined>()
  })

})

describe('Falsy', () => {

  it('should be the falsy values with a literal type', () => {
    expectTypeOf<Falsy>().toEqualTypeOf<false | 0 | 0n | '' | null | undefined>()
  })

  it('should leave the truthy part when excluded', () => {
    expectTypeOf<Exclude<string | boolean | Nil, Falsy>>().toEqualTypeOf<string | true>()
  })

})

describe('Combine', () => {

  it('should flatten an intersection into one object type', () => {
    expectTypeOf<Combine<
      & Entity
      & User
    >>().toEqualTypeOf<{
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

describe('Difference', () => {

  it('should keep only the non-shared fields', () => {
    expectTypeOf<Difference<A, B>>().toEqualTypeOf<{ a: string, b: boolean }>()
  })

})

describe('Intersection', () => {

  it('should keep only the shared fields, typed from the second type', () => {
    expectTypeOf<Intersection<A, B>>().toEqualTypeOf<{ shared: string }>()
  })

})

describe('Merge', () => {

  it('should merge both types with the second winning on shared fields', () => {
    expectTypeOf<Merge<A, B>>().toEqualTypeOf<{ a: string, b: boolean, shared: string }>()
  })

})

describe('ObjectKeys', () => {

  it('should list only non-function keys', () => {
    expectTypeOf<ObjectKeys<Model>>().toEqualTypeOf<'id' | 'name'>()
  })

})

describe('ObjectValues', () => {

  it('should list only non-function value types', () => {
    expectTypeOf<ObjectValues<{ a: 1, b: 'x', fn: () => void }>>().toEqualTypeOf<1 | 'x'>()
  })

})

describe('Mutable', () => {

  it('should strip readonly', () => {
    expectTypeOf<Mutable<{ readonly id: number }>>().toEqualTypeOf<{ id: number }>()
  })

})

describe('Reflect', () => {

  it('should make every field optional', () => {
    expectTypeOf<Reflect<Entity>>().toEqualTypeOf<{ created_at?: Date, id?: number }>()
  })

})

describe('Malformed', () => {

  it('should make every field optional and unknown', () => {
    expectTypeOf<Malformed<Entity>>().toEqualTypeOf<{ created_at?: unknown, id?: unknown }>()
  })

})

describe('DeepPartial', () => {

  it('should make nested fields optional', () => {
    expectTypeOf<DeepPartial<{ user: { id: number } }>>().toEqualTypeOf<{ user?: { id?: number } }>()
  })

  it('should make array items partial', () => {
    expectTypeOf<DeepPartial<{ users: { id: number }[] }>>().toEqualTypeOf<{ users?: { id?: number }[] }>()
  })

})

describe('DeepReadonly', () => {

  it('should make nested fields readonly', () => {
    expectTypeOf<DeepReadonly<{ user: { id: number } }>>().toEqualTypeOf<{ readonly user: { readonly id: number } }>()
  })

})

describe('PickRest', () => {

  it('should drop the given keys', () => {
    expectTypeOf<PickRest<User, 'password'>>().toEqualTypeOf<{ email: string, login: string }>()
  })

})

describe('ExcludeExact / ExtractExact', () => {

  it('should list the keys except the given ones', () => {
    expectTypeOf<ExcludeExact<User, 'password'>>().toEqualTypeOf<'email' | 'login'>()
  })

  it('should list only the given keys', () => {
    expectTypeOf<ExtractExact<User, 'email' | 'login'>>().toEqualTypeOf<'email' | 'login'>()
  })

})

describe('TypePicker / TypeOmit', () => {

  type Action = 'CASCADE' | 'NO ACTION' | 'RESTRICT' | 'SET NULL'

  it('should keep only the given members', () => {
    expectTypeOf<TypePicker<Action, 'CASCADE' | 'SET NULL'>>().toEqualTypeOf<'CASCADE' | 'SET NULL'>()
  })

  it('should drop the given members', () => {
    expectTypeOf<TypeOmit<Action, 'RESTRICT'>>().toEqualTypeOf<'CASCADE' | 'NO ACTION' | 'SET NULL'>()
  })

})

describe('Toggle', () => {

  type Target = Toggle<{ cpa: number, roas: number }>

  it('should accept exactly one of the keys', () => {
    expectTypeOf<{ cpa: number }>().toExtend<Target>()
    expectTypeOf<{ roas: number }>().toExtend<Target>()
  })

  it('should NOT accept both keys', () => {
    expectTypeOf<{ cpa: number, roas: number }>().not.toExtend<Target>()
  })

  it('should NOT accept none of the keys', () => {
    expectTypeOf<{}>().not.toExtend<Target>()
  })

})

describe('Checkbox', () => {

  type Flags = Checkbox<{ a: number, b: string }>

  it('should accept any non-empty subset of the keys', () => {
    expectTypeOf<{ a: number }>().toExtend<Flags>()
    expectTypeOf<{ a: number, b: string }>().toExtend<Flags>()
  })

  it('should NOT accept an empty object', () => {
    expectTypeOf<{}>().not.toExtend<Flags>()
  })

})

describe('KeysSelector', () => {

  type Fields = KeysSelector<Model>

  it('should accept a non-empty selection of data keys', () => {
    expectTypeOf<{ id: true }>().toExtend<Fields>()
  })

  it('should NOT accept an empty selection', () => {
    expectTypeOf<{}>().not.toExtend<Fields>()
  })

  it('should NOT offer function keys', () => {
    expectTypeOf<keyof Fields>().toEqualTypeOf<'id' | 'name'>()
  })

})

describe('Dictionary', () => {

  it('should make every key optional', () => {
    expectTypeOf<Dictionary<'eu' | 'us', number>>().toEqualTypeOf<{ eu?: number, us?: number }>()
  })

})

describe('Blueprint', () => {

  it('should map every data key to undefined', () => {
    expectTypeOf<Blueprint<Model>>().toEqualTypeOf<{ id: undefined, name: undefined }>()
  })

})

describe('IntRange', () => {

  it('should list the integers from F up to, but not including, T', () => {
    expectTypeOf<IntRange<2, 5>>().toEqualTypeOf<2 | 3 | 4>()
  })

  it('should NOT include T itself', () => {
    expectTypeOf<5>().not.toExtend<IntRange<2, 5>>()
  })

})

describe('Enum', () => {

  it('should accept a const object with capitalized keys', () => {
    expectTypeOf<{ Error: 'ERROR', Success: 'SUCCESS' }>().toExtend<Enum<Uppercase<string>>>()
  })

  it('should NOT accept values outside the value type', () => {
    expectTypeOf<{ Error: 'error' }>().not.toExtend<Enum<Uppercase<string>>>()
  })

})

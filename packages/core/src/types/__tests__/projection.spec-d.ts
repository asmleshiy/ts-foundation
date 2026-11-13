import { describe, expectTypeOf, it } from 'vitest'

import {
  DeepImmutable,
  DeepProjection,
  FlipSchema,
  GroupBy,
  Immutable,
  Lens,
  LensProjection,
  Projection,
  Projections,
  SwitchSchema,
  Undefinable,
} from '..'

const SYM: unique symbol = Symbol('sym')

type User = {
  readonly id: number
  name?: string
  save: () => void
  [SYM]: string
}

type A = { a: string, shared: number }
type B = { b: boolean, fn: () => void, shared: string }

describe('Projection', () => {

  it('should keep the data fields, optional ones optional and readonly removed', () => {
    expectTypeOf<Projection<User>>().toEqualTypeOf<{ id: number, name?: string }>()
  })

  it('should NOT keep function-valued or symbol keys', () => {
    expectTypeOf<keyof Projection<User>>().toEqualTypeOf<'id' | 'name'>()
  })

})

describe('DeepProjection', () => {

  it('should project nested objects and array items', () => {
    type Order = {
      items: { id: number, total: () => number }[]
      owner: { name?: string, save: () => void }
      save: () => void
    }

    expectTypeOf<DeepProjection<Order>>().toEqualTypeOf<{
      items: { id: number }[]
      owner: { name?: string }
    }>()
  })

})

describe('Immutable', () => {

  it('should make the data fields readonly and keep optional ones optional', () => {
    expectTypeOf<Immutable<User>>().toEqualTypeOf<{ readonly id: number, readonly name?: string }>()
  })

})

describe('DeepImmutable', () => {

  it('should make nested data fields readonly', () => {
    expectTypeOf<DeepImmutable<{ user: { id: number, save: () => void } }>>().toEqualTypeOf<{
      readonly user: { readonly id: number }
    }>()
  })

})

describe('Undefinable', () => {

  it('should add undefined to every field', () => {
    expectTypeOf<Undefinable<{ id: number, gone: undefined }>>().toEqualTypeOf<{ id: number | undefined, gone: undefined }>()
  })

})

describe('SwitchSchema / FlipSchema', () => {

  it('should rename fields by the schema and drop unmapped ones', () => {
    expectTypeOf<SwitchSchema<{ extra: boolean, userId: string }, { userId: 'user_id' }>>().toEqualTypeOf<{ user_id: string }>()
  })

  it('should swap the keys and values of a schema', () => {
    expectTypeOf<FlipSchema<{ userId: 'user_id' }>>().toEqualTypeOf<{ readonly user_id: 'userId' }>()
  })

})

describe('Lens', () => {

  type Data = { id: string, name: string, save: () => void }

  it('should accept a lens over a subset of the data keys', () => {
    expectTypeOf<{ id: undefined }>().toExtend<Lens<Data>>()
    expectTypeOf<{ id: undefined, name: undefined }>().toExtend<Lens<Data>>()
  })

  it('should NOT accept an empty lens', () => {
    expectTypeOf<{}>().not.toExtend<Lens<Data>>()
  })

  it('should NOT accept unknown or function-valued keys', () => {
    expectTypeOf<{ nope: undefined }>().not.toExtend<Lens<Data>>()
    expectTypeOf<{ save: undefined }>().not.toExtend<Lens<Data>>()
  })

})

describe('LensProjection', () => {

  it('should pick the lens fields, each possibly undefined', () => {
    expectTypeOf<LensProjection<{ id: number, name: string }, { id: undefined }>>().toEqualTypeOf<{ id: number | undefined }>()
  })

})

describe('GroupBy', () => {

  it('should map each group key to an array of entries', () => {
    expectTypeOf<GroupBy<{ id: number }, 'even' | 'odd'>>().toEqualTypeOf<Record<'even' | 'odd', { id: number }[]>>()
  })

})

describe('Projections', () => {

  it('should select fields without function-valued ones', () => {
    expectTypeOf<Projections.Select<{ id: unknown, save: unknown }, User>>().toEqualTypeOf<{ id: number }>()
  })

  it('should subtract fields and drop function-valued ones', () => {
    expectTypeOf<Projections.Subtract<{ id: unknown }, User>>().toEqualTypeOf<{ name?: string }>()
  })

  it('should project the difference', () => {
    expectTypeOf<Projections.Difference<A, B>>().toEqualTypeOf<{ a: string, b: boolean }>()
  })

  it('should project the intersection', () => {
    expectTypeOf<Projections.Intersection<A, B>>().toEqualTypeOf<{ shared: string }>()
  })

  it('should project the merge', () => {
    expectTypeOf<Projections.Merge<A, B>>().toEqualTypeOf<{ a: string, b: boolean, shared: string }>()
  })

  it('should project the override and keep optional fields optional', () => {
    expectTypeOf<Projections.Override<{ id: string }, User>>().toEqualTypeOf<{ id: string, name?: string }>()
  })

  it('should project the extension', () => {
    expectTypeOf<Projections.Extend<{ deleted_at: Date }, User>>().toEqualTypeOf<{ deleted_at: Date, id: number, name?: string }>()
  })

})

describe('Projection: data fields only', () => {

  const KEY: unique symbol = Symbol('key')

  class Entity {

    static table = 'users'

    static find (): Entity {
      return new Entity()
    }

    #secret = 1
    private hidden = 2
    id = 1
    onSave = (): void => {}
    [KEY] = 'symbol-keyed'

    get label (): string {
      return String(this.#secret + this.hidden)
    }

    save (): void {}

  }

  type Fields = {
    any: any
    ctor: typeof Entity
    fn: () => void
    fnOrNull: (() => void) | null
    fnOrString: (() => void) | string
    id: number
    optFn?: () => void
    unknown: unknown
  }

  it('should keep only the data fields of a class instance', () => {
    expectTypeOf<keyof Projection<Entity>>().toEqualTypeOf<'id' | 'label'>()
  })

  it('should keep only the static data of a class', () => {
    expectTypeOf<keyof Projection<typeof Entity>>().toEqualTypeOf<'table'>()
  })

  it('should drop functions, optional methods and constructors', () => {
    expectTypeOf<keyof Projection<Fields>>().toEqualTypeOf<'any' | 'fnOrNull' | 'fnOrString' | 'id' | 'unknown'>()
  })

  it('should make a function-or-data field optional without its function members', () => {
    expectTypeOf<Projection<Fields>['fnOrString']>().toEqualTypeOf<string | undefined>()
    expectTypeOf<Projection<Fields>['fnOrNull']>().toEqualTypeOf<null | undefined>()
  })

  it('should keep any and unknown fields as they are', () => {
    expectTypeOf<Projection<Fields>['any']>().toBeAny()
    expectTypeOf<Projection<Fields>['unknown']>().toBeUnknown()
  })

})

describe('DeepProjection / DeepImmutable: leaves and optional nesting', () => {

  type Nested = {
    buf: Uint8Array
    created: Date
    error: Error
    ids: ReadonlySet<number>
    list: readonly { f: () => void, id: number }[]
    owner?: { id: number, save: () => void }
    re: RegExp
    tags: Map<string, number>
  }

  it('should keep built-ins as leaves', () => {
    expectTypeOf<DeepProjection<Nested>>().toExtend<{
      buf: Uint8Array
      created: Date
      error: Error
      ids: ReadonlySet<number>
      re: RegExp
      tags: Map<string, number>
    }>()
  })

  it('should project optional nested objects', () => {
    expectTypeOf<DeepProjection<Nested>['owner']>().toEqualTypeOf<{ id: number } | undefined>()
  })

  it('should project the items of readonly arrays', () => {
    expectTypeOf<DeepProjection<Nested>['list']>().toEqualTypeOf<{ id: number }[]>()
  })

  it('should keep built-ins as leaves and project optional nesting when immutable', () => {
    expectTypeOf<DeepImmutable<Nested>['created']>().toEqualTypeOf<Date>()
    expectTypeOf<DeepImmutable<Nested>['owner']>().toEqualTypeOf<{ readonly id: number } | undefined>()
  })

})

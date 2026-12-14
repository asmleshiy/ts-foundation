import { faker } from '@faker-js/faker'
import { TypeFailure } from '@ts-foundation/core/exceptions'
import {
  afterEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import { Field, Schema } from '..'
import { installMetadata } from '../lib/metadata'

const METADATA = Symbol.for('Symbol.metadata')

type StandardContext<V> = ClassFieldDecoratorContext<object, V>

const contextOf = <V> (name: string | symbol, metadata: object, overrides: Partial<StandardContext<V>> = {}): StandardContext<V> => ({
  access: {
    get: vi.fn(),
    has: vi.fn(),
    set: vi.fn(),
  },
  addInitializer: () => undefined,
  kind: 'field',
  metadata: metadata as DecoratorMetadataObject,
  name,
  private: false,
  static: false,
  ...overrides,
})

describe('the field registry', () => {

  describe('happy path', () => {

    describe('when a class extends another', () => {

      it('should take the parent\'s fields first, then its own', () => {
        // Given:
        class Base {

          @Field.String()
          id: string

        }

        class User extends Base {

          @Field.String()
          name: string

        }

        // When:
        const result = Schema.parse({
          of: User,
          value: {
            id: 'a',
            name: 'b',
          },
        })

        // Then:
        expect(Object.keys(result)).toEqual(['id', 'name'])
      })

      it('should replace a field it declares again, with declare, in its place', () => {
        // Given:
        class User {

          @Field.Int({ min: 0 })
          age: number

          @Field.String()
          name: string

        }

        class Adult extends User {

          @Field.Int({ min: 18 })
          declare age: number

        }

        const value = {
          age: 10,
          name: 'a',
        }

        // When:
        const adult = Schema.safeParse({
          of: Adult,
          value,
        })
        const user = Schema.safeParse({
          of: User,
          value,
        })

        // Then:
        expect(adult).toEqual({
          issues: [expect.objectContaining({
            code: 'too_small',
            path: 'age',
          })],
          success: false,
        })
        expect(user.success).toBe(true)
        expect(Object.keys(Schema.parse({
          of: Adult,
          value: {
            ...value,
            age: 20,
          },
        }))).toEqual(['age', 'name'])
      })

    })

    describe('when fields are declared with standard decorators', () => {

      it('should read them from the class metadata, a subclass\'s inheriting its parent\'s', () => {
        // Given:
        const parent = {}
        const child = Object.create(parent) as object

        class Base {}

        class User extends Base {}

        Object.defineProperty(Base, METADATA, { value: parent })
        Object.defineProperty(User, METADATA, { value: child })
        Field.String()(undefined, contextOf<string>('id', parent))
        Field.Int()(undefined, contextOf<number>('age', child))

        // When:
        const result = Schema.parse({
          of: User,
          value: {
            age: '7',
            id: 'a',
          },
        })

        // Then:
        expect(result).toEqual({
          age: 7,
          id: 'a',
        })
      })

    })

    describe('when the package is imported', () => {

      it('should install Symbol.metadata', () => {
        expect(Reflect.get(Symbol, 'metadata')).toBe(METADATA)
      })

      it('should keep a Symbol.metadata the runtime has', () => {
        // Given:
        const own = Symbol(faker.lorem.word())

        Reflect.set(Symbol, 'metadata', own)

        // When:
        installMetadata()

        // Then:
        expect(Reflect.get(Symbol, 'metadata')).toBe(own)
        Reflect.set(Symbol, 'metadata', METADATA)
      })

    })

  })

  describe('error paths', () => {

    afterEach(() => {
      Reflect.set(Symbol, 'metadata', METADATA)
    })

    describe('when a field has two Field decorators', () => {

      it('should throw TypeFailure', () => {
        // Given:
        class User {

          name: string

        }

        Field.String()(User.prototype, 'name')

        // When:
        const call = (): void => Field.Email()(User.prototype, 'name')

        // Then:
        expect(call).toThrow(TypeFailure)
      })

      it('should throw TypeFailure in the standard form', () => {
        // Given:
        const metadata = {}

        Field.String()(undefined, contextOf<string>('name', metadata))

        // When:
        const call = (): void => Field.Email()(undefined, contextOf<string>('name', metadata))

        // Then:
        expect(call).toThrow(TypeFailure)
      })

    })

    describe('when the field cannot hold input', () => {

      it.each<[string, () => void]>([
        ['a symbol key', () => Field.String()({}, Symbol('name'))],
        ['a static field', () => Field.String()(class {}, 'name')],
        ['a standard static field', () => Field.String()(undefined, contextOf<string>('name', {}, { static: true }))],
        ['a standard private field', () => Field.String()(undefined, contextOf<string>('#name', {}, { private: true }))],
        ['a standard accessor', () => Reflect.apply(Field.String(), undefined, [undefined, {
          ...contextOf<string>('name', {}),
          kind: 'accessor',
        }])],
      ])('should throw TypeFailure for %s', (_case, call) => {
        expect(call).toThrow(TypeFailure)
      })

    })

    describe('when the runtime has no Symbol.metadata', () => {

      it('should read only the legacy fields', () => {
        // Given:
        class User {

          @Field.String()
          name: string

        }

        Reflect.set(Symbol, 'metadata', undefined)

        // When:
        const result = Schema.parse({
          of: User,
          value: { name: 'a' },
        })

        // Then:
        expect(result).toEqual({ name: 'a' })
      })

    })

  })

})

import { faker } from '@faker-js/faker'
import { TypeFailure } from '@ts-foundation/core/exceptions'
import { type } from 'arktype'
import { describe, expect, it } from 'vitest'

import { Field, Schema } from '..'

class Category {

  @Field.String()
  name: string

  @Field.Array({ of: () => Category })
  children: Category[]

  @Field.Object({ of: () => Owner, optional: true })
  owner?: Owner

}

/**
 * @description Made before `Owner` is declared: copying `Category`'s fields does not call its lazy references.
 */
const CategoryPatch = Schema.Partial({ of: Category })

class Owner {

  @Field.String({ secret: true })
  token: string

  @Field.Record({ of: () => Category })
  categories: Record<string, Category>

}

describe('lazy class references', () => {

  describe('happy path', () => {

    it('should parse a class that refers to itself into instances of it', () => {
      // Given:
      const name = faker.lorem.word()

      // When:
      const result = Schema.parse({
        of: Category,
        value: { children: [{ children: [], name }], name: faker.lorem.word() },
      })

      // Then:
      expect(result).toBeInstanceOf(Category)
      expect(result.children[0]).toBeInstanceOf(Category)
      expect(result.children[0]?.name).toBe(name)
    })

    it('should parse classes that refer to each other, the one declared below included', () => {
      // When:
      const result = Schema.parse({
        of: Category,
        value: {
          children: [],
          name: faker.lorem.word(),
          owner: { categories: { main: { children: [], name: faker.lorem.word() } }, token: faker.string.alphanumeric(8) },
        },
      })

      // Then:
      expect(result.owner).toBeInstanceOf(Owner)
      expect(result.owner?.categories.main).toBeInstanceOf(Category)
    })

    it('should report an issue deep in the tree under its path', () => {
      // When:
      const result = Schema.safeParse({
        of: Category,
        value: { children: [{ children: [{ children: [], name: 1 }], name: 'b' }], name: 'a' },
      })

      // Then:
      expect(result).toEqual(expect.objectContaining({
        issues: [expect.objectContaining({ code: 'invalid_type', path: 'children[0].children[0].name' })],
      }))
    })

    it('should encode through the class it refers to, masking its secrets', () => {
      // Given:
      const category = Schema.parse({
        of: Category,
        value: { children: [], name: 'a', owner: { categories: {}, token: faker.string.alphanumeric(8) } },
      })

      // When:
      const result = Schema.encode({ mask_secrets: true, value: category })

      // Then:
      expect(result).toEqual({ children: [], name: 'a', owner: { categories: {}, token: '********' } })
    })

    it('should document the class itself as # and the other class under $defs', () => {
      // When:
      const result = Schema.json({ of: Category })

      // Then:
      expect(result.properties).toEqual({
        children: { items: { $ref: '#' }, type: 'array' },
        name: { type: 'string' },
        owner: { $ref: '#/$defs/Owner' },
      })
      expect(result.$defs).toEqual({ Owner: expect.objectContaining({ type: 'object' }) })
    })

    it('should document both classes as OpenAPI components referring to each other', () => {
      // When:
      const { schemas } = Schema.openapi({ schemas: [Category] })

      // Then:
      expect(Object.keys(schemas)).toEqual(expect.arrayContaining(['Category', 'Owner']))
      expect(schemas.Owner).toEqual(expect.objectContaining({
        properties: expect.objectContaining({
          categories: expect.objectContaining({ additionalProperties: { $ref: '#/components/schemas/Category' } }),
        }),
      }))
    })

    it('should give Schema.describe the class a Field.Object refers to', () => {
      // When:
      const owner = Schema.describe({ of: Category }).find(({ key }) => key === 'owner')

      // Then:
      expect(owner?.of).toBe(Owner)
    })

    it('should keep the lazy references of a class mapped before the class they name', () => {
      // When:
      const result = Schema.parse({
        of: CategoryPatch,
        value: { owner: { categories: {}, token: faker.string.alphanumeric(8) } },
      })

      // Then:
      expect(result.owner).toBeInstanceOf(Owner)
    })

  })

  describe('edge cases', () => {

    it('should call the function once, on first use', () => {
      // Given:
      class Leaf {

        @Field.String()
        name: string

      }

      let calls = 0

      const of = (): typeof Leaf => {
        calls += 1

        return Leaf
      }

      class Branch {

        @Field.Array({ of })
        leaves: Leaf[]

      }

      // When:
      Schema.parse({ of: Branch, value: { leaves: [{ name: 'a' }] } })
      Schema.parse({ of: Branch, value: { leaves: [] } })

      // Then:
      expect(calls).toBe(1)
    })

    it('should not call the function when the field is declared', () => {
      // Given:
      let calls = 0

      // When:
      Field.Object({
        of: () => {
          calls += 1

          return Category
        },
      })

      // Then:
      expect(calls).toBe(0)
    })

    it('should still read a function declaration as a class', () => {
      // Given:
      function Legacy (this: { name: string }): void {}

      Field.String()(Legacy.prototype, 'name')

      class Holder {

        @Field.Object({ of: Legacy as unknown as new () => { name: string } })
        legacy: { name: string }

      }

      // When:
      const result = Schema.parse({ of: Holder, value: { legacy: { name: 'a' } } })

      // Then:
      expect(result.legacy).toBeInstanceOf(Legacy)
    })

    it('should reject an ArkType type as of when the field is declared, not take it for a lazy reference', () => {
      // When:
      const sut = () => Field.Array({ of: type('string') as never })

      // Then:
      expect(sut).toThrow(TypeFailure)
      expect(sut).toThrow('Field.Array takes a field, a class or a function returning one as of')
    })

  })

  describe('error paths', () => {

    it.each<[string, () => unknown, unknown]>([
      ['Field.Array', () => Field.Array({ of: (() => 'Category') as never }), [{}]],
      ['Field.Object', () => Field.Object({ of: (() => undefined) as never }), {}],
    ])('should throw TypeFailure on first use when the function given to %s returns no class', (_, decorate, value) => {
      // Given:
      class Holder {}

      Reflect.apply(decorate() as (...args: unknown[]) => void, undefined, [Holder.prototype, 'value'])

      // When:
      const sut = () => Schema.parse({ of: Holder, value: { value } })

      // Then:
      expect(sut).toThrow(TypeFailure)
      expect(sut).toThrow(/takes a class from the function given as of/)
    })

  })

})

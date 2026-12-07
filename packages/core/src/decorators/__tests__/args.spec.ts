import { faker } from '@faker-js/faker'
import { type } from 'arktype'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  Mock,
  vi,
} from 'vitest'

import { Fn, Method } from '..'
import {
  ConflictFailure,
  FailureInstance,
  TypeFailure,
  ValidationFailure,
} from '../../exceptions'
import { StandardIssueLike, StandardSchemaLike } from '../lib/method.types'

import { standardOf } from './standard'

class UserValidationFailure extends ValidationFailure {}

type Named = {
  name: string
}

type NameHolder = {
  name?: unknown
}

const toNumber = standardOf<number>(value => Number.isNaN(Number(value))
  ? { issues: [{ message: 'not a number' }] }
  : Number(value))

const named = standardOf<Named>(value => typeof (value as NameHolder).name === 'string'
  ? value as Named
  : {
    issues: [{
      code: 'invalid_type',
      message: 'name is missing',
      path: ['name'],
    }],
  })

describe('Method.Args', () => {

  let body: Mock
  let value: string

  class Target {

    @Method.Args({ of: [toNumber, undefined, (given: unknown) => String(given).toUpperCase()] })
    convert (count: number, raw: unknown, label: string): unknown[] {
      return body(this, count, raw, label)
    }

    @Method.Args({
      names: ['body', 'count'],
      of: [named, toNumber],
    })
    async create (input: Named, count: number): Promise<unknown> {
      return body(input, count)
    }

    @Method.Args({
      exception: UserValidationFailure,
      of: [named],
    })
    async strict (input: Named): Promise<unknown> {
      return body(input)
    }

  }

  const thrown = (e: unknown) => (): never => {
    throw e
  }

  beforeEach(() => {
    body = vi.fn()
    value = faker.string.alpha(10)
    body.mockImplementation((...args: unknown[]) => args)
  })

  afterEach(() => {
    vi.resetAllMocks()
  })

  describe('happy path', () => {

    describe('when the arguments are valid', () => {

      it('should call the method with what each entry gives', () => {
        // Given:
        const sut = new Target()
        const raw = { any: value }

        // When:
        const result = Reflect.apply(sut.convert, sut, ['7', raw, value])

        // Then:
        expect(result).toEqual([sut, 7, raw, value.toUpperCase()])
      })

      it('should leave the arguments past of as given', () => {
        // Given:
        const signal = new AbortController().signal
        const sut = Fn.Args({ of: [toNumber] })((...args: unknown[]) => args)

        // When:
        const result = Reflect.apply(sut, undefined, ['3', signal, value])

        // Then:
        expect(result).toEqual([3, signal, value])
      })

      it('should give a function every argument, so it can supply one', () => {
        // Given:
        const supply = vi.fn().mockReturnValue(value)
        const sut = Fn.Args({ of: [undefined, supply] })(function greet (name: string, user: string): string {
          return `${ name }:${ user }`
        })

        // When:
        const result = Reflect.apply(sut, undefined, ['ann'])

        // Then:
        expect(result).toBe(`ann:${ value }`)
        expect(supply).toHaveBeenCalledExactlyOnceWith(undefined, ['ann'])
        expect(sut.name).toBe('greet')
      })

    })

    describe('when an entry is a Standard Schema that is a function, as an ArkType type', () => {

      it('should validate with it, never call it as a converter', () => {
        // Given:
        const sut = Fn.Args({ of: [type('string.numeric.parse')] })((count: unknown) => count)

        // When:
        const result = sut('7')

        // Then:
        expect(result).toBe(7)
      })

    })

  })

  describe('error paths', () => {

    describe('when an ArkType type refuses an argument', () => {

      it('should throw ValidationFailure with ArkType\'s issues', () => {
        // Given:
        const sut = Fn.Args({
          names: ['user'],
          of: [type({ email: 'string.email' })],
        })((user: unknown) => user)

        // When:
        const call = (): unknown => sut({ email: 'x' })

        // Then:
        expect(call).toThrow(ValidationFailure)
        expect(call).toThrow(expect.objectContaining({
          args: {
            issues: [{
              code: 'pattern',
              message: 'must be an email address',
              path: 'user.email',
            }],
          },
        }))
      })

    })

    describe('when arguments are invalid', () => {

      it('should fail with one ValidationFailure for all of them, by name, without calling the method', async () => {
        // Given:
        const sut = new Target()

        // When:
        const result = Reflect.apply(sut.create, sut, [{}, 'many'])

        // Then:
        await expect(result).rejects.toBeInstanceOf(ValidationFailure)
        await expect(result).rejects.toMatchObject({
          args: {
            issues: [
              {
                code: 'invalid_type',
                message: 'name is missing',
                path: 'body.name',
              },
              {
                code: 'custom',
                message: 'not a number',
                path: 'count',
              },
            ],
          },
          message: 'create takes invalid arguments: body.name: name is missing; count: not a number',
          method: 'create',
          sender: 'Method.Args',
        })
        expect(body).not.toHaveBeenCalled()
      })

      it('should name an argument by its position without names', () => {
        // Given:
        const sut = new Target()

        // When:
        const call = (): unknown => Reflect.apply(sut.convert, sut, ['x', undefined, value])

        // Then:
        expect(call).toThrow(expect.objectContaining({ args: { issues: [expect.objectContaining({ path: '[0]' })] } }))
      })

      it.each<[string, StandardIssueLike['path'], string]>([
        ['keys', ['a', 'b'], '[0].a.b'],
        ['indexes', ['list', 2], '[0].list[2]'],
        ['keys given as objects', [{ key: 'a' }, { key: 0 }], '[0].a[0]'],
      ])('should join the path of an issue of %s', (_case, path, joined) => {
        // Given:
        const sut = Fn.Args({ of: [standardOf(() => ({ issues: [{ message: 'bad', path }] }))] })((input: unknown) => input)

        // When:
        const call = (): unknown => sut(value)

        // Then:
        expect(call).toThrow(expect.objectContaining({ args: { issues: [expect.objectContaining({ path: joined })] } }))
      })

      it('should give an issue with the message of a function that throws', () => {
        // Given:
        const sut = Fn.Args({ of: [thrown(new Error('no such user'))] })((user: unknown) => user)

        // When:
        const call = (): unknown => sut(value)

        // Then:
        expect(call).toThrow(expect.objectContaining({
          args: {
            issues: [{
              code: 'custom',
              message: 'no such user',
              path: '[0]',
            }],
          },
        }))
      })

      it('should fail with the class exception names', async () => {
        // Given:
        const sut = new Target()

        // When:
        const result = Reflect.apply(sut.strict, sut, [{}])

        // Then:
        await expect(result).rejects.toBeInstanceOf(UserValidationFailure)
        await expect(result).rejects.toMatchObject({
          issues: [{
            code: 'invalid_type',
            message: 'name is missing',
            path: '[0].name',
          }],
        })
      })

      it('should throw a failure of any class built from the failure args', () => {
        // Given:
        const sut = Fn.Args({
          exception: ConflictFailure,
          of: [toNumber],
        })((count: number) => count)

        // When:
        const call = (): unknown => sut(Number.NaN)

        // Then:
        expect(call).toThrow(ConflictFailure)
        expect(call).toThrow(expect.objectContaining({ args: { issues: [expect.objectContaining({ path: '[0]' })] } }))
      })

    })

    describe('when the method is async', () => {

      class Stacked {

        @Method.Args({ of: [toNumber] })
        @Method.Trace()
        async above (count: number): Promise<unknown> {
          return body(count)
        }

        @Method.Trace()
        @Method.Args({ of: [toNumber] })
        async below (count: number): Promise<unknown> {
          return body(count)
        }

      }

      it('should reject rather than throw, so a caller\'s catch gets the failure', async () => {
        // Given:
        const sut = new Target()

        // When:
        const result = Reflect.apply(sut.create, sut, [{}, 'many'])

        // Then:
        expect(result).toBeInstanceOf(Promise)
        await expect(result).rejects.toBeInstanceOf(ValidationFailure)
      })

      it.each<[string, keyof Stacked]>([
        ['above', 'above'],
        ['under', 'below'],
      ])('should reject when Args sits %s another decorator', async (_case, method) => {
        // Given:
        const sut = new Stacked()

        // When:
        const result = Reflect.apply(sut[method], sut, ['x'])

        // Then:
        expect(result).toBeInstanceOf(Promise)
        await expect(result).rejects.toBeInstanceOf(ValidationFailure)
        expect(body).not.toHaveBeenCalled()
      })

      it('should reject for an async function wrapped by Fn.Args', async () => {
        // Given:
        const sut = Fn.Args({ of: [toNumber] })(async (count: number) => body(count))

        // When:
        const result = sut(Number.NaN)

        // Then:
        await expect(result).rejects.toBeInstanceOf(ValidationFailure)
      })

      it('should reject through Fn.compose, the async mark kept by the wrapper below', async () => {
        // Given:
        const sut = Fn.compose(
          Fn.Args({ of: [toNumber] }),
          Fn.Trace(),
          async (count: number) => body(count),
        )

        // When:
        const result = sut(Number.NaN)

        // Then:
        expect(result).toBeInstanceOf(Promise)
        await expect(result).rejects.toBeInstanceOf(ValidationFailure)
      })

      it('should reject TypeFailure for a schema that validates asynchronously', async () => {
        // Given:
        const later: StandardSchemaLike<string> = {
          '~standard': {
            validate: async given => ({ value: String(given) }),
            vendor: 'test',
            version: 1,
          },
        }
        const sut = Fn.Args({ of: [later] })(async (input: string) => body(input))

        // When:
        const result = sut(value)

        // Then:
        await expect(result).rejects.toBeInstanceOf(TypeFailure)
        expect(body).not.toHaveBeenCalled()
      })

    })

    describe('when a function returns a promise without being declared async', () => {

      it('should throw, the function taken for a sync one', () => {
        // Given:
        const sut = Fn.Args({ of: [toNumber] })((count: number) => Promise.resolve(body(count)))

        // When:
        const call = (): unknown => sut(Number.NaN)

        // Then:
        expect(call).toThrow(ValidationFailure)
      })

    })

    describe('when a schema validates asynchronously', () => {

      it('should throw TypeFailure without calling the method', () => {
        // Given:
        const later: StandardSchemaLike<string> = {
          '~standard': {
            validate: async given => ({ value: String(given) }),
            vendor: 'test',
            version: 1,
          },
        }
        const sut = Fn.Args({ of: [later] })((input: string) => body(input))

        // When:
        const call = (): unknown => sut(value)

        // Then:
        expect(call).toThrow(TypeFailure)
        expect(body).not.toHaveBeenCalled()
      })

    })

    describe('when the args are invalid', () => {

      it.each<[string, unknown]>([
        ['an of that is no list', { of: toNumber }],
        ['an entry that is no schema or function', { of: ['number'] }],
        ['names that are not strings', {
          names: [1],
          of: [toNumber],
        }],
        ['names that are no list', {
          names: 'count',
          of: [toNumber],
        }],
        ['an exception that is no class', {
          exception: 'ValidationFailure',
          of: [toNumber],
        }],
        ['a scope that is not a scope', {
          of: [toNumber],
          scope: { name: 'billing' },
        }],
      ])('should throw TypeFailure for %s', (_case, args) => {
        expect(() => Reflect.apply(Method.Args, undefined, [args])).toThrow(TypeFailure)
        expect(() => Reflect.apply(Fn.Args, undefined, [args])).toThrow(TypeFailure)
      })

    })

  })

  describe('a failure thrown', () => {

    it('should be a FailureInstance', () => {
      expect(new ValidationFailure()).toBeInstanceOf(FailureInstance)
    })

  })

})

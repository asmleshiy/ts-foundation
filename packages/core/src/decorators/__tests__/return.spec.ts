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
  RuntimeFailure,
  TypeFailure,
} from '../../exceptions'
import { Out, Output } from '../../operators'

import { asyncStandardOf, standardOf } from './standard'

type Named = {
  name: string
}

type NameHolder = {
  name?: unknown
}

type Page = {
  items: Named[]
  total: number
}

const named = standardOf<Named>(value => typeof (value as NameHolder | undefined)?.name === 'string'
  ? value as Named
  : {
    issues: [{
      code: 'invalid_type',
      message: 'name is missing',
      path: ['name'],
    }],
  })

const upper = (user: Named): Named => ({ name: user.name.toUpperCase() })

describe('Method.Return', () => {

  let body: Mock
  let name: string

  class Target {

    @Method.Return({ of: upper })
    convert (id: string): Named {
      return body(this, id)
    }

    @Method.Return({ of: (user: Named, args: unknown[]): Named => ({ name: `${ user.name }:${ String(args[0]) }` }) })
    async tag (id: string): Promise<Named> {
      return body(id)
    }

    @Method.Return({ of: named })
    async find (id: string): Promise<Named> {
      return body(id)
    }

    @Method.Return({ of: named })
    read (): Named {
      return body()
    }

    @Method.Return({ of: asyncStandardOf<Named>() })
    async later (): Promise<Named> {
      return body()
    }

    @Method.Return({ of: asyncStandardOf<Named>() })
    readLater (): Named {
      return body()
    }

    @Method.Return({
      exception: RuntimeFailure,
      of: named,
    })
    async strict (): Promise<Named> {
      return body()
    }

    @Method.Return({
      of: upper,
      wrap: Output.wrap,
    })
    async output (): Out<Named> {
      return body()
    }

    @Method.Return({
      of: named,
      wrap: { get: (page: Page): Named | undefined => page.items[0] },
    })
    async page (): Promise<Page> {
      return body()
    }

  }

  beforeEach(() => {
    body = vi.fn()
    name = faker.person.firstName()
  })

  afterEach(() => {
    vi.resetAllMocks()
  })

  describe('happy path', () => {

    describe('when of is a function', () => {

      it('should give its result for a sync method, called with this', () => {
        // Given:
        const sut = new Target()

        body.mockReturnValue({ name })

        // When:
        const result = sut.convert('1')

        // Then:
        expect(result).toEqual({ name: name.toUpperCase() })
        expect(body).toHaveBeenCalledWith(sut, '1')
      })

      it('should map the awaited value of an async method, given its arguments', async () => {
        // Given:
        body.mockResolvedValue({ name })

        // When:
        const result = await new Target().tag('7')

        // Then:
        expect(result).toEqual({ name: `${ name }:7` })
      })

    })

    describe('when of is a Standard Schema', () => {

      it('should give the value it outputs for an async method', async () => {
        // Given:
        body.mockResolvedValue({ name })

        // When:
        const result = await new Target().find('1')

        // Then:
        expect(result).toEqual({ name })
      })

      it('should give the value it outputs for a sync method', () => {
        // Given:
        body.mockReturnValue({ name })

        // When:
        const result = new Target().read()

        // Then:
        expect(result).toEqual({ name })
      })

      it('should wait for one validating asynchronously on an async method', async () => {
        // Given:
        body.mockResolvedValue({ name })

        // When:
        const result = await new Target().later()

        // Then:
        expect(result).toEqual({ name })
      })

    })

    describe('when of is a Standard Schema that is a function, as an ArkType type', () => {

      it('should give the value it outputs, never call it as a converter', () => {
        // Given:
        const sut = Fn.Return({ of: type('string.trim') })((): string => '  ann  ')

        // When:
        const result = sut()

        // Then:
        expect(result).toBe('ann')
      })

    })

    describe('when wrap is given', () => {

      it('should put what of gives into a new Output with Output.wrap', async () => {
        // Given:
        const output = Output.from({ name })

        body.mockResolvedValue(output)

        // When:
        const result = await new Target().output()

        // Then:
        expect(result).toEqual(Output.from({ name: name.toUpperCase() }))
        expect(result).not.toBe(output)
      })

      it('should return the result as it is without set', async () => {
        // Given:
        const page: Page = {
          items: [{ name }],
          total: 1,
        }

        body.mockResolvedValue(page)

        // When:
        const result = await new Target().page()

        // Then:
        expect(result).toBe(page)
      })

    })

  })

  describe('edge cases', () => {

    describe('when an Output carries a failure or a cancel', () => {

      it.each([
        ['a failure', () => Output.failure(new RuntimeFailure({ message: faker.lorem.sentence() }))],
        ['a cancel', () => Output.canceled()],
      ])('should return one carrying %s as it is without checking its result', async (_, outputOf) => {
        // Given:
        const output = outputOf()

        body.mockResolvedValue(output)

        // When:
        const result = await new Target().output()

        // Then:
        expect(result).toBe(output)
      })

    })

    describe('when used as a function wrapper', () => {

      it('should check the result of the function and keep its name', async () => {
        // Given:
        const find = async (id: string): Promise<Named> => body(id)
        const sut = Fn.Return({ of: named })(find)

        body.mockResolvedValue({ name })

        // When:
        const result = await sut('1')

        // Then:
        expect(result).toEqual({ name })
        expect(sut.name).toBe('find')
      })

    })

  })

  describe('error paths', () => {

    describe('when the result is invalid', () => {

      it('should reject with one RuntimeFailure, its paths starting at return', async () => {
        // Given:
        body.mockResolvedValue({})

        // When:
        const call = new Target().find('1')

        // Then:
        await expect(call).rejects.toBeInstanceOf(RuntimeFailure)
        await expect(call).rejects.toMatchObject({
          args: {
            issues: [{
              code: 'invalid_type',
              message: 'name is missing',
              path: 'return.name',
            }],
          },
          message: 'find returns an invalid result: return.name: name is missing',
          method: 'find',
          sender: 'Method.Return',
        })
      })

      it('should throw for a sync method', () => {
        // Given:
        body.mockReturnValue({})

        // When:
        const call = (): Named => new Target().read()

        // Then:
        expect(call).toThrow(RuntimeFailure)
      })

      it('should reject with the class exception names', async () => {
        // Given:
        body.mockResolvedValue({})

        // When:
        const call = new Target().strict()

        // Then:
        await expect(call).rejects.toBeInstanceOf(RuntimeFailure)
      })

      it('should check the value wrap takes out', async () => {
        // Given:
        body.mockResolvedValue({
          items: [],
          total: 0,
        })

        // When:
        const call = new Target().page()

        // Then:
        await expect(call).rejects.toMatchObject({ args: { issues: [expect.objectContaining({ path: 'return.name' })] } })
      })

    })

    describe('when an ArkType type refuses the result', () => {

      it('should throw RuntimeFailure with ArkType\'s issues', () => {
        // Given:
        const sut = Fn.Return({ of: type({ name: 'string' }) })((): unknown => ({ name: 1 }))

        // When:
        const call = (): unknown => sut()

        // Then:
        expect(call).toThrow(RuntimeFailure)
        expect(call).toThrow(expect.objectContaining({
          args: {
            issues: [{
              code: 'domain',
              message: 'must be a string',
              path: 'return.name',
            }],
          },
        }))
      })

    })

    describe('when a function throws', () => {

      const broken = (): never => {
        throw new Error('broken')
      }
      const one = async (): Promise<Named> => ({ name: 'one' })

      it.each<[string, () => Promise<Named>]>([
        ['of', Fn.Return({ of: (): Named => broken() })(one)],
        ['get', Fn.Return({
          of: upper,
          wrap: { get: (): Named => broken() },
        })(one)],
        ['set', Fn.Return({
          of: upper,
          wrap: {
            get: (user: Named): Named => user,
            set: (): Named => broken(),
          },
        })(one)],
      ])('should give an issue at return with the message of a throwing %s', async (_case, sut) => {
        // When:
        const call = sut()

        // Then:
        await expect(call).rejects.toMatchObject({
          args: {
            issues: [{
              code: 'custom',
              message: 'broken',
              path: 'return',
            }],
          },
        })
      })

    })

    describe('when a schema validates asynchronously on a sync method', () => {

      it('should throw TypeFailure', () => {
        // Given:
        body.mockReturnValue({ name })

        // When:
        const call = (): Named => new Target().readLater()

        // Then:
        expect(call).toThrow(TypeFailure)
      })

    })

    describe('when the args are invalid', () => {

      it.each<[string, unknown]>([
        ['no args', undefined],
        ['an of that is no schema or function', { of: 'named' }],
        ['an exception that is no class', {
          exception: 'RuntimeFailure',
          of: named,
        }],
        ['a wrap that is no object', {
          of: named,
          wrap: Output.getResult,
        }],
        ['a wrap without get', {
          of: named,
          wrap: { set: Output.from },
        }],
        ['a set that is no function', {
          of: named,
          wrap: {
            get: Output.getResult,
            set: 'from',
          },
        }],
        ['a scope that is not a scope', {
          of: named,
          scope: { name: 'billing' },
        }],
      ])('should throw TypeFailure for %s', (_case, args) => {
        expect(() => Reflect.apply(Method.Return, undefined, [args])).toThrow(TypeFailure)
        expect(() => Reflect.apply(Fn.Return, undefined, [args])).toThrow(TypeFailure)
      })

    })

  })

})

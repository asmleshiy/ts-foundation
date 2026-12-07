import { faker } from '@faker-js/faker'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  Mock,
  vi,
} from 'vitest'

import { Method } from '..'
import { OperationAbortedIssue, TypeFailure } from '../../exceptions'

import { contextOf } from './context'

type Run = (this: object, value: string) => Promise<string | undefined>

describe('Method.Single', () => {

  let calls: Mock
  let value: string
  let gate: Promise<void>
  let release: () => void

  class Target {

    constructor (readonly id: string) {}

    @Method.Single()
    async run (input: string): Promise<string | undefined> {
      calls(this.id, input)
      await gate

      return `${ this.id }:${ input }`
    }

    @Method.Single({ error: true })
    async pull (input: string): Promise<string> {
      calls(this.id, input)
      await gate

      return input
    }

    @Method.Single()
    async fail (): Promise<void> {
      calls(this.id)
      await gate

      throw new Error('boom')
    }

    @Method.Single({ by: (account: string) => account })
    async sync (account: string): Promise<string | undefined> {
      calls(this.id, account)
      await gate

      return account
    }

    @Method.Single()
    static async shared (input: string): Promise<string | undefined> {
      calls(input)
      await gate

      return input
    }

  }

  beforeEach(() => {
    calls = vi.fn()
    value = faker.string.alpha(10)
    gate = new Promise(resolve => { release = resolve })
  })

  afterEach(vi.resetAllMocks)

  describe('when no other call runs', () => {

    it('should run the method with its arguments and this', async () => {
      // Given:
      const target = new Target(faker.string.uuid())

      // When:
      const sut = target.run(value)

      release()

      // Then:
      await expect(sut).resolves.toBe(`${ target.id }:${ value }`)
      expect(calls).toHaveBeenCalledWith(target.id, value)
    })

  })

  describe('when a call runs on the same instance', () => {

    it('should resolve the overlapping call to undefined without running it', async () => {
      // Given: a call in progress
      const target = new Target(faker.string.uuid())
      const first = target.run(value)

      // When:
      const sut = await target.run(value)

      // Then:
      expect(sut).toBeUndefined()
      expect(calls).toHaveBeenCalledTimes(1)

      release()
      await expect(first).resolves.toBe(`${ target.id }:${ value }`)
    })

    it('should throw OperationAbortedIssue for the overlapping call with error: true', async () => {
      // Given: a call in progress
      const target = new Target(faker.string.uuid())
      const first = target.pull(value)

      // When:
      const sut = target.pull(value)

      // Then:
      await expect(sut).rejects.toBeInstanceOf(OperationAbortedIssue)
      expect(calls).toHaveBeenCalledTimes(1)

      release()
      await expect(first).resolves.toBe(value)
    })

  })

  describe('when a call runs on another instance', () => {

    it('should run the call', async () => {
      // Given: a call in progress on instance a
      const a = new Target(faker.string.uuid())
      const b = new Target(faker.string.uuid())
      const first = a.run(value)

      // When:
      const sut = b.run(value)

      release()

      // Then:
      await expect(sut).resolves.toBe(`${ b.id }:${ value }`)
      await expect(first).resolves.toBe(`${ a.id }:${ value }`)
      expect(calls).toHaveBeenCalledTimes(2)
    })

  })

  describe('when the running call has settled', () => {

    it('should run the next call after a success', async () => {
      // Given: a finished call
      const target = new Target(faker.string.uuid())

      release()
      await target.run(value)

      // When:
      const sut = await target.run(value)

      // Then:
      expect(sut).toBe(`${ target.id }:${ value }`)
      expect(calls).toHaveBeenCalledTimes(2)
    })

    it('should run the next call after a failure', async () => {
      // Given: a failed call
      const target = new Target(faker.string.uuid())

      release()
      await expect(target.fail()).rejects.toThrow('boom')

      // When:
      const sut = target.fail()

      // Then:
      await expect(sut).rejects.toThrow('boom')
      expect(calls).toHaveBeenCalledTimes(2)
    })

  })

  describe('when the method is static', () => {

    it('should lock it per class', async () => {
      // Given: a call in progress
      const first = Target.shared(value)

      // When:
      const sut = await Target.shared(value)

      // Then:
      expect(sut).toBeUndefined()
      expect(calls).toHaveBeenCalledTimes(1)

      release()
      await expect(first).resolves.toBe(value)
    })

  })

  it('should keep the method name', () => {
    expect(new Target(faker.string.uuid()).run.name).toBe('run')
  })

  describe('when used as a standard decorator', () => {

    let sut: Run

    let owner: object

    beforeEach(() => {
      owner = {}

      const run: Run = async function (this: object, input: string) {
        calls(this, input)
        await gate

        return input
      }

      sut = Method.Single()(run, contextOf('run', run))
    })

    it('should resolve an overlapping call on the same object to undefined', async () => {
      // Given: a call in progress
      const first = sut.call(owner, value)

      // When:
      const second = await sut.call(owner, value)

      // Then:
      expect(second).toBeUndefined()
      expect(calls).toHaveBeenCalledWith(owner, value)
      expect(calls).toHaveBeenCalledTimes(1)

      release()
      await expect(first).resolves.toBe(value)
    })

    it('should keep the method name', () => {
      expect(sut.name).toBe('run')
    })

  })

  describe('when by is given', () => {

    it('should skip a call of a group already running', async () => {
      // Given: group a runs
      const target = new Target(faker.string.uuid())
      const running = target.sync('a')

      // When:
      const sut = await target.sync('a')

      // Then:
      expect(sut).toBeUndefined()
      release()
      await expect(running).resolves.toBe('a')
    })

    it('should run a call of another group at once', async () => {
      // Given: group a runs
      const target = new Target(faker.string.uuid())
      const running = target.sync('a')

      // When:
      const sut = target.sync('b')

      release()

      // Then:
      await expect(sut).resolves.toBe('b')
      await expect(running).resolves.toBe('a')
    })

    it('should keep groups per instance', async () => {
      // Given: group a runs on one instance
      const running = new Target(faker.string.uuid()).sync('a')

      // When:
      const sut = new Target(faker.string.uuid()).sync('a')

      release()

      // Then:
      await expect(sut).resolves.toBe('a')
      await expect(running).resolves.toBe('a')
    })

    it('should run a group again once its call settled', async () => {
      // Given: group a ran
      const target = new Target(faker.string.uuid())

      release()
      await target.sync('a')

      // When:
      const sut = await target.sync('a')

      // Then:
      expect(sut).toBe('a')
      expect(calls).toHaveBeenCalledTimes(2)
    })

    it('should reject with TypeFailure when by returns no string', async () => {
      // Given:
      class Numbered {

        @Method.Single({ by: (id: number) => id as unknown as string })
        async run (id: number): Promise<number | undefined> {
          calls(id)

          return id
        }

      }

      // When:
      const sut = new Numbered().run(faker.number.int())

      // Then:
      await expect(sut).rejects.toBeInstanceOf(TypeFailure)
      expect(calls).not.toHaveBeenCalled()
    })

  })

})

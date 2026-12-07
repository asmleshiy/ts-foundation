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

import { contextOf } from './context'

type Run = (this: object, value: string) => void

describe('Method.Once', () => {

  let init: Mock
  let value: string
  let error: Error

  class Target {

    @Method.Once()
    start (input?: string): void {
      init(this, input)
    }

    @Method.Once()
    async load (): Promise<void> {
      await init(this)
    }

    @Method.Once()
    static setup (): void {
      init(this)
    }

  }

  class Frozen {

    constructor () {
      Object.freeze(this)
    }

    @Method.Once()
    start (): void {
      init(this)
    }

  }

  beforeEach(() => {
    init = vi.fn()
    value = faker.string.alpha(10)
    error = new Error(faker.lorem.word())
  })

  afterEach(vi.resetAllMocks)

  describe('when the method is sync', () => {

    it('should run the first call with its arguments and this', () => {
      // Given:
      const target = new Target()

      // When:
      const sut = target.start(value)

      // Then:
      expect(sut).toBeUndefined()
      expect(init).toHaveBeenCalledExactlyOnceWith(target, value)
    })

    it('should skip later calls', () => {
      // Given:
      const target = new Target()

      target.start(value)

      // When:
      const sut = target.start(value)

      // Then:
      expect(sut).toBeUndefined()
      expect(init).toHaveBeenCalledTimes(1)
    })

    it('should run again after a throw', () => {
      // Given: the first call throws
      const target = new Target()

      init.mockImplementationOnce(() => { throw error })
      expect(() => target.start()).toThrow(error)

      // When:
      target.start()
      target.start()

      // Then:
      expect(init).toHaveBeenCalledTimes(2)
    })

  })

  describe('when the method is async', () => {

    it('should run once for concurrent calls and share the run', async () => {
      // Given:
      const target = new Target()

      // When:
      const first = target.load()
      const sut = target.load()

      // Then:
      expect(sut).toBe(first)
      await expect(sut).resolves.toBeUndefined()
      expect(init).toHaveBeenCalledTimes(1)
    })

    it('should resolve later calls without running', async () => {
      // Given:
      const target = new Target()

      await target.load()

      // When:
      const sut = target.load()

      // Then:
      await expect(sut).resolves.toBeUndefined()
      expect(init).toHaveBeenCalledTimes(1)
    })

    it('should run again after a rejection', async () => {
      // Given: the first call rejects
      const target = new Target()

      init.mockRejectedValueOnce(error)
      await expect(target.load()).rejects.toBe(error)

      // When:
      await target.load()
      await target.load()

      // Then:
      expect(init).toHaveBeenCalledTimes(2)
    })

  })

  describe('when called on different instances', () => {

    it('should run once per instance', () => {
      // Given:
      const a = new Target()
      const b = new Target()

      a.start()

      // When:
      b.start()

      // Then:
      expect(init).toHaveBeenCalledTimes(2)
    })

  })

  describe('when the method is static', () => {

    it('should run once per class', () => {
      // When:
      Target.setup()
      Target.setup()

      // Then:
      expect(init).toHaveBeenCalledExactlyOnceWith(Target)
    })

  })

  describe('when the instance is frozen', () => {

    it('should run once and write nothing to the instance', () => {
      // Given:
      const frozen = new Frozen()

      // When:
      frozen.start()
      frozen.start()

      // Then:
      expect(init).toHaveBeenCalledTimes(1)
      expect(Object.getOwnPropertySymbols(frozen)).toEqual([])
    })

  })

  it('should keep the method name', () => {
    expect(new Target().start.name).toBe('start')
  })

  describe('when used as a standard decorator', () => {

    let sut: Run

    let owner: object

    beforeEach(() => {
      owner = {}

      const run: Run = function (this: object, input: string) {
        init(this, input)
      }

      sut = Method.Once()(run, contextOf('run', run))
    })

    it('should run once per object', () => {
      // When:
      sut.call(owner, value)
      sut.call(owner, value)

      // Then:
      expect(init).toHaveBeenCalledExactlyOnceWith(owner, value)
    })

    it('should keep the method name', () => {
      expect(sut.name).toBe('run')
    })

  })

})

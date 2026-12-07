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

import { TsFoundation } from '..'
import { DISPOSERS, registerDisposer, registrations } from '../lib/registry'

describe(TsFoundation.name, () => {

  let dispose: Mock
  let owner: object

  beforeEach(() => {
    dispose = vi.fn()
    owner = { id: faker.string.uuid() }
  })

  afterEach(async () => {
    await TsFoundation.dispose()
    vi.resetAllMocks()
  })

  describe('dispose', () => {

    describe('when called without an instance', () => {

      it('should run every disposer', async () => {
        // Given:
        const other = vi.fn()

        registerDisposer(owner, dispose)
        registerDisposer({}, other)

        // When:
        await TsFoundation.dispose()

        // Then:
        expect(dispose).toHaveBeenCalledOnce()
        expect(other).toHaveBeenCalledOnce()
      })

      it('should resolve once async disposers have settled', async () => {
        // Given: a disposer that settles later
        let settle: () => void = () => undefined

        registerDisposer(owner, () => new Promise<void>(resolve => { settle = resolve }))

        // When:
        const sut = vi.fn()

        void TsFoundation.dispose().then(sut)
        await Promise.resolve()

        // Then: not before the disposer settles
        expect(sut).not.toHaveBeenCalled()

        settle()
        await vi.waitFor(() => expect(sut).toHaveBeenCalledOnce())
      })

    })

    describe('when called with an instance', () => {

      it('should run only that instance\'s disposers', async () => {
        // Given:
        const other = vi.fn()

        registerDisposer(owner, dispose)
        registerDisposer({}, other)

        // When:
        await TsFoundation.dispose(owner)

        // Then:
        expect(dispose).toHaveBeenCalledOnce()
        expect(other).not.toHaveBeenCalled()
      })

    })

    describe('when called with a scope', () => {

      it('should run only the disposers of that scope', async () => {
        // Given:
        const scope = TsFoundation.newScope({ name: faker.string.alpha(8) })
        const other = vi.fn()

        registerDisposer(owner, dispose, scope)
        registerDisposer(owner, other, TsFoundation.newScope({ name: faker.string.alpha(8) }))

        // When:
        await TsFoundation.dispose(scope)

        // Then:
        expect(dispose).toHaveBeenCalledOnce()
        expect(other).not.toHaveBeenCalled()
      })

      it('should run the disposers registered without a scope for the global one', async () => {
        // Given:
        const scoped = vi.fn()

        registerDisposer(owner, dispose)
        registerDisposer(owner, scoped, TsFoundation.newScope({ name: faker.string.alpha(8) }))

        // When:
        await TsFoundation.dispose(TsFoundation.reset())

        // Then:
        expect(dispose).toHaveBeenCalledOnce()
        expect(scoped).not.toHaveBeenCalled()
      })

    })

    describe('when a disposer has run', () => {

      it('should NOT run it again', async () => {
        // Given:
        registerDisposer(owner, dispose)
        await TsFoundation.dispose()

        // When:
        await TsFoundation.dispose()

        // Then:
        expect(dispose).toHaveBeenCalledOnce()
      })

    })

    describe('when a disposer was removed', () => {

      it('should NOT run it', async () => {
        // Given:
        const unregister = registerDisposer(owner, dispose)

        unregister()

        // When:
        await TsFoundation.dispose()

        // Then:
        expect(dispose).not.toHaveBeenCalled()
      })

    })

    describe('when a disposer fails', () => {

      it.each([
        ['throws', () => { throw new Error('boom') }],
        ['rejects', () => Promise.reject(new Error('boom'))],
      ])('should resolve and run the others when one %s', async (_, failing) => {
        // Given:
        registerDisposer(owner, failing)
        registerDisposer(owner, dispose)

        // When:
        const sut = TsFoundation.dispose()

        // Then:
        await expect(sut).resolves.toBeUndefined()
        expect(dispose).toHaveBeenCalledOnce()
      })

    })

    describe('when another copy of the package registered a disposer', () => {

      it('should run it through the shared registry', async () => {
        // Given: a registration added straight to the global set, as another copy does
        const shared = Reflect.get(globalThis, Symbol.for('@ts-foundation/core/disposers'))

        shared.add({ dispose, owner })

        // When:
        await TsFoundation.dispose()

        // Then:
        expect(shared).toBe(registrations())
        expect(DISPOSERS).toBe(Symbol.for('@ts-foundation/core/disposers'))
        expect(dispose).toHaveBeenCalledOnce()
      })

    })

    describe('when nothing is registered', () => {

      it('should resolve', async () => {
        await expect(TsFoundation.dispose()).resolves.toBeUndefined()
      })

    })

  })

})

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
import { MemoryBusStore } from '../../stores'
import { whenStore } from '../lib/scope'

describe(whenStore.name, () => {

  let bus: MemoryBusStore
  let take: Mock

  beforeEach(() => {
    bus = new MemoryBusStore()
    take = vi.fn()
  })

  afterEach(() => {
    TsFoundation.reset()
    vi.resetAllMocks()
  })

  describe('when the store is registered', () => {

    it('should take it at once', () => {
      // Given:
      TsFoundation.setStore({ bus })

      // When:
      whenStore('bus', take)

      // Then:
      expect(take).toHaveBeenCalledExactlyOnceWith(bus)
    })

  })

  describe('when the store is registered later', () => {

    it('should take it once registered', () => {
      // Given:
      whenStore('bus', take)

      // When:
      TsFoundation.setStore({ bus })

      // Then:
      expect(take).toHaveBeenCalledExactlyOnceWith(bus)
    })

    it('should take it once only', () => {
      // Given:
      whenStore('bus', take)
      TsFoundation.setStore({ bus })

      // When:
      TsFoundation.setStore({ bus: new MemoryBusStore() })

      // Then:
      expect(take).toHaveBeenCalledOnce()
    })

    it('should keep waiting while other stores are registered', () => {
      // Given:
      whenStore('bus', take)
      TsFoundation.setStore({ cache: undefined })

      // When:
      TsFoundation.setStore({ bus })

      // Then:
      expect(take).toHaveBeenCalledExactlyOnceWith(bus)
    })

    it('should NOT take it after waiting stopped', () => {
      // Given:
      const stop = whenStore('bus', take)

      stop()

      // When:
      TsFoundation.setStore({ bus })

      // Then:
      expect(take).not.toHaveBeenCalled()
    })

  })

  describe('when a new scope waits', () => {

    it('should take the global scope\'s store once set', () => {
      // Given:
      whenStore('bus', take, TsFoundation.newScope({ name: faker.string.alpha(8) }))

      // When:
      TsFoundation.setStore({ bus })

      // Then:
      expect(take).toHaveBeenCalledExactlyOnceWith(bus)
    })

    it('should take its own store once set', () => {
      // Given:
      const scope = TsFoundation.newScope({ name: faker.string.alpha(8) })

      whenStore('bus', take, scope)

      // When:
      scope.setStore({ bus })

      // Then:
      expect(take).toHaveBeenCalledExactlyOnceWith(bus)
    })

    it('should NOT take a store set on another scope', () => {
      // Given:
      whenStore('bus', take, TsFoundation.newScope({ name: faker.string.alpha(8) }))

      // When:
      TsFoundation.newScope({ name: faker.string.alpha(8) }).setStore({ bus })

      // Then:
      expect(take).not.toHaveBeenCalled()
    })

  })

})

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
import { whenStore } from '../lib/stores-registry'

describe(whenStore.name, () => {

  let bus: MemoryBusStore
  let take: Mock

  beforeEach(() => {
    bus = new MemoryBusStore()
    take = vi.fn()
  })

  afterEach(() => {
    TsFoundation.setup({ stores: { bus: undefined } })
    vi.resetAllMocks()
  })

  describe('when the store is registered', () => {

    it('should take it at once', () => {
      // Given:
      TsFoundation.setup({ stores: { bus } })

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
      TsFoundation.setup({ stores: { bus } })

      // Then:
      expect(take).toHaveBeenCalledExactlyOnceWith(bus)
    })

    it('should take it once only', () => {
      // Given:
      whenStore('bus', take)
      TsFoundation.setup({ stores: { bus } })

      // When:
      TsFoundation.setup({ stores: { bus: new MemoryBusStore() } })

      // Then:
      expect(take).toHaveBeenCalledOnce()
    })

    it('should keep waiting while other stores are registered', () => {
      // Given:
      whenStore('bus', take)
      TsFoundation.setup({ stores: { cache: undefined } })

      // When:
      TsFoundation.setup({ stores: { bus } })

      // Then:
      expect(take).toHaveBeenCalledExactlyOnceWith(bus)
    })

    it('should NOT take it after waiting stopped', () => {
      // Given:
      const stop = whenStore('bus', take)

      stop()

      // When:
      TsFoundation.setup({ stores: { bus } })

      // Then:
      expect(take).not.toHaveBeenCalled()
    })

  })

})

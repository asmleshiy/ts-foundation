import {
  describeCacheStoreContract,
  describeLockStoreContract,
  describeRateStoreContract,
} from '@ts-foundation/stores-contract'

import { MemoryCacheStore, MemoryLockStore, MemoryRateStore } from '..'

describeCacheStoreContract(MemoryCacheStore.name, () => new MemoryCacheStore())
describeLockStoreContract(MemoryLockStore.name, () => new MemoryLockStore())
describeRateStoreContract(MemoryRateStore.name, () => new MemoryRateStore())

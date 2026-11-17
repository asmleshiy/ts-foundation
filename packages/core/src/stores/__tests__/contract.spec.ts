import {
  describeCacheStoreContract,
  describeLockStoreContract,
  describeQueueStoreContract,
  describeRateStoreContract,
} from '@ts-foundation/stores-contract'

import {
  MemoryCacheStore,
  MemoryLockStore,
  MemoryQueueStore,
  MemoryRateStore,
} from '..'

describeCacheStoreContract(MemoryCacheStore.name, () => new MemoryCacheStore())
describeLockStoreContract(MemoryLockStore.name, () => new MemoryLockStore())
describeQueueStoreContract(MemoryQueueStore.name, () => new MemoryQueueStore())
describeRateStoreContract(MemoryRateStore.name, () => new MemoryRateStore())

import {
  describeBusStoreContract,
  describeCacheStoreContract,
  describeLockStoreContract,
  describeQueueStoreContract,
  describeRateStoreContract,
} from '@ts-foundation/stores-contract'

import {
  MemoryBusStore,
  MemoryCacheStore,
  MemoryLockStore,
  MemoryQueueStore,
  MemoryRateStore,
} from '..'

describeBusStoreContract(MemoryBusStore.name, () => new MemoryBusStore())
describeCacheStoreContract(MemoryCacheStore.name, () => new MemoryCacheStore())
describeLockStoreContract(MemoryLockStore.name, () => new MemoryLockStore())
describeQueueStoreContract(MemoryQueueStore.name, () => new MemoryQueueStore())
describeRateStoreContract(MemoryRateStore.name, () => new MemoryRateStore())

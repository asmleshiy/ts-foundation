import { faker } from '@faker-js/faker'
import { StoreKey } from '@ts-foundation/core/stores'

/**
 * @description A fresh key per test, so suites can share one store (a Redis) without collisions.
 */
export const freshKey = (): StoreKey => ({
  id: faker.string.uuid(),
  name: `contract.${ faker.string.alpha(12) }`,
})

export type StoreFactory<T> = () => Promise<T> | T

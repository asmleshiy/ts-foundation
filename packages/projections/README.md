# @ts-foundation/projections

Runtime object projections whose results are precisely typed.

```sh
pnpm add @ts-foundation/projections
```

```ts
import { merge, projection, switchSchema } from '@ts-foundation/projections'

merge({ a: 1, shared: 1 }, { shared: 'x' })
// { a: 1, shared: 'x' } — typed { a: number, shared: string }

switchSchema({ userId: '42' }, { userId: 'user_id' } as const)
// { user_id: '42' }

projection({ id: 1, save () {} })
// { id: 1 } — functions dropped, keys sorted, nested objects projected
```

Also available: `difference`, `intersection`, `flipSchema`, `immutable`, `lens`, `groupBy`.

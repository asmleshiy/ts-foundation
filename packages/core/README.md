# @ts-foundation/core

Utility types, typed exceptions, result/value operators and method decorators.

```sh
pnpm add @ts-foundation/core
```

## Utility types

```ts
import type { Combine, Override, Select } from '@ts-foundation/core'

type Entity = {
  created_at: Date
  id: number
}

type User = {
  email: string
  login: string
}

type UserEntity = Combine<
  & Entity
  & User
>

type Credentials = Select<{ login: unknown }, UserEntity>
// { login: string }

type SerializedUser = Override<{ created_at: string }, UserEntity>
// { created_at: string, email: string, id: number, login: string }
```

Also available: `Subtract`, `Extend`, `Difference`, `Intersection`, `Merge`, `Toggle`, `Checkbox`,
`ObjectKeys`, `ObjectValues`, `Mutable`, `DeepPartial`, `DeepReadonly`, `IntRange`, `Enum` and more.

## Exceptions

A hierarchy of `Issue` (expected rejections) and `Failure` (errors with `sender`, `method`, `args`)
classes, each carrying a stable `code` from `ISSUE_CODE` and an `http_status`:

```ts
import { Http404NotFoundFailure, ISSUE_CODE } from '@ts-foundation/core'

const failure = new Http404NotFoundFailure({ args: { id } })

failure.code === ISSUE_CODE.Http404NotFound // true
failure.http_status // 404
```

## Operators

- `Value` — `orThrowNilResult`, `firstOrThrowEmptyArray`, `trueOrThrowCondition`, …
- `Output` — a result/failure container with `fromError`, `resultOrThrowFailure`, …
- `Http` — maps HTTP error responses to the matching `Http*Failure`
- `Resolve` — normalises unknown errors into issues

## Decorators

Legacy (`experimentalDecorators`) method decorators for async methods:

```ts
import { Method } from '@ts-foundation/core'

class Service {

  @Method.Retry({ count: 3, delay_ms: 1_000 })
  async fetch () {}

  @Method.Single({ error: true })
  async sync () {}

  @Method.Throttle({ limit: 10, timeout_ms: 500 })
  async send () {}

}
```

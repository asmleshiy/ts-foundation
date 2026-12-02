# @ts-foundation/core

TypeScript foundation library. Each feature is a subpath export and is also re-exported from the root.

| Subpath                          | Feature                                                        | Status |
|----------------------------------|----------------------------------------------------------------|--------|
| `@ts-foundation/core/types`      | Utility types and projections                                  | ready  |
| `@ts-foundation/core/utils`      | Runtime helpers                                                | ready  |
| `@ts-foundation/core/exceptions` | Typed issues and failures with stable codes                    | ready  |
| `@ts-foundation/core/operators`  | Value guards, error conversion, results and HTTP error mapping | ready  |

```sh
pnpm add @ts-foundation/core
```

## Types

Type-only: importing them adds no runtime code.

```ts
import { Combine, Override } from '@ts-foundation/core/types'
// or from the root: import { Combine, Override } from '@ts-foundation/core'
```

Every type has a JSDoc example; hover it in your editor for the details.

### Shaping objects

| Type                         | What it does                                               |
|------------------------------|------------------------------------------------------------|
| `Combine<T>`                 | flattens an intersection into one object type              |
| `Select<TSelect, TFrom>`     | `TFrom`'s fields whose keys are in `TSelect`, keys checked |
| `Subtract<TSubtract, TFrom>` | `TFrom` without the keys of `TSubtract`, keys checked      |
| `Override<TFields, TFrom>`   | replaces the types of fields that exist on `TFrom`         |
| `Extend<TFields, TFrom>`     | replaces existing fields and adds new ones                 |
| `Difference<T1, T2>`         | fields present in only one of the two                      |
| `Intersection<T1, T2>`       | shared fields, typed from `T2`                             |
| `Merge<T1, T2>`              | both, `T2` winning on shared fields                        |
| `PickRest<T, K>`             | `Omit` with checked keys                                   |
| `Mutable<T>`                 | strips `readonly`                                          |
| `Reflect<T>`                 | every field optional                                       |
| `Malformed<T>`               | every field optional and `unknown`                         |
| `DeepPartial<T>`             | recursive `Partial`                                        |
| `DeepReadonly<T>`            | recursive `Readonly`                                       |

### Keys, values and constraints

| Type                 | What it does                                               |
|----------------------|------------------------------------------------------------|
| `ObjectKeys<T>`      | non-function keys of `T`, as strings                       |
| `ObjectValues<T>`    | non-function value types of `T`                            |
| `ExcludeExact<T, K>` | keys of `T` except `K`, keys checked                       |
| `ExtractExact<T, K>` | the keys `K` of `T`, keys checked                          |
| `TypePicker<T, K>`   | members `K` of the union `T`, members checked              |
| `TypeOmit<T, K>`     | members of the union `T` except `K`, members checked       |
| `Checkbox<T, Keys>`  | at least one of `Keys` is required                         |
| `Toggle<T, Keys>`    | exactly one of `Keys` is set                               |
| `KeysSelector<T>`    | non-empty `{ [key]: true }` selection of `T`'s data keys   |
| `Blueprint<T>`       | `{ [key]: undefined }` over `T`'s data keys, for key lists |
| `Dictionary<K, V>`   | a record whose every key is optional                       |

### Case conversion

| Type           | What it does                                         |
|----------------|------------------------------------------------------|
| `SnakeCase<T>` | `T` in snake_case, the literal `toSnakeCase` returns |
| `CamelCase<T>` | `T` in camelCase, the literal `toCamelCase` returns  |
| `KebabCase<T>` | `T` in kebab-case, the literal `toKebabCase` returns |

```ts
import { CamelCase, SnakeCase } from '@ts-foundation/core/types'

type Column = SnakeCase<'userId'> // 'user_id'
type Field = CamelCase<'http_server'> // 'httpServer'
```
| `Enum<T>` | constraint for const-object enums                                           |
|-----------|-----------------------------------------------------------------------------|
| `Falsy`   | `false \| 0 \| 0n \| '' \| null \| undefined`: the falsy values with a type |
| `Nil`     | `null \| undefined`                                                         |

```ts
import { Enum, ObjectValues } from '@ts-foundation/core/types'

export const State = {
  Success: 'SUCCESS',
  Error: 'ERROR',
} as const

Object.freeze(State satisfies Enum<Uppercase<string>>)

export type State = ObjectValues<typeof State> // 'SUCCESS' | 'ERROR'
```

### Projections

A projection is the **data part** of a type: what remains once everything that is not a data field is cut
off. It describes the plain object a projection function returns.

| Type                       | What it does                                                    |
|----------------------------|-----------------------------------------------------------------|
| `Projection<T>`            | the data fields of `T`                                          |
| `DeepProjection<T>`        | `Projection` at every level, through arrays and optional fields |
| `Immutable<T>`             | `Projection` with every field `readonly`                        |
| `DeepImmutable<T>`         | `Immutable` at every level                                      |
| `Undefinable<T>`           | adds `\| undefined` to every field                              |
| `SwitchSchema<T, TSchema>` | renames fields by a `{ from: to }` schema                       |
| `FlipSchema<T>`            | swaps the keys and values of a schema                           |

What a projection keeps:

| Field                                                    | In a projection                              |
|----------------------------------------------------------|----------------------------------------------|
| data fields                                              | kept; optional stays optional, no `readonly` |
| functions, methods, arrow properties, constructors       | dropped                                      |
| optional methods (`save?: () => void`)                   | dropped                                      |
| function or data (`(() => void) \| string`)              | optional, without the function (`?: string`) |
| symbol keys, a class's `prototype`                       | dropped                                      |
| built-ins in the deep variants (`Date`, `Map`, `Set`, …) | kept as they are                             |

```ts
import { Projection } from '@ts-foundation/core/types'

type User = { readonly id: number, name?: string, save: () => void }

type UserData = Projection<User> // { id: number, name?: string }
```

Two things a type cannot tell apart from data fields:

- **getters and setters** are kept by the type, but live on the prototype and are skipped at runtime;
- **TypeScript `private` / `protected` fields** are hidden by the type, but are ordinary properties at runtime,
  so a projection copies them. Use `#private` for fields that must never be projected.

`Select`, `Subtract`, `Override` and `Extend` also exist as projections, under the `Projections` namespace:

```ts
import { Projections } from '@ts-foundation/core/types'

type User = { id: number, name: string, save: () => void }

type Picked = Projections.Select<{ id: unknown, save: unknown }, User> // { id: number }
```

## Utils

Runtime helpers with no dependencies.

```ts
import { chunk, projection } from '@ts-foundation/core/utils'
// or from the root: import { chunk, projection } from '@ts-foundation/core'
```

### Common helpers

| Function               | What it does                                                                             |
|------------------------|------------------------------------------------------------------------------------------|
| `isNil(value)`         | `value` is `null` or `undefined`, as a type guard                                        |
| `sleep(ms)`            | resolves after `ms` milliseconds                                                         |
| `chunk(array, size)`   | `array` in consecutive slices of `size`, the last one shorter; `size` a positive integer |
| `round(value, digits)` | `value` rounded half away from zero to `digits` decimals, from 0 to 100                  |

```ts
import { chunk, round } from '@ts-foundation/core/utils'

chunk([1, 2, 3, 4, 5], 2) // [[1, 2], [3, 4], [5]]
round(1.005, 2) // 1.01, where Math.round(1.005 * 100) / 100 gives 1
round(-2.5, 0) // -3
```

`round` shifts the decimal exponent instead of multiplying, so values such as `1.005` round as written. A `size` or
`digits` out of range throws `TypeFailure`.

### Type predicates

Type guards that take `unknown`, never throw and never convert.

| Function                | `true` when `value` is                                                                 |
|-------------------------|----------------------------------------------------------------------------------------|
| `isObject(value)`       | an object, not `null`: arrays, `Date`, `Map` and class instances included; no function |
| `isPlainObject(value)`  | an object with the prototype `Object.prototype` or `null`: a literal, a parsed JSON    |
| `isFiniteNumber(value)` | a number other than `NaN`, `Infinity` and `-Infinity`                                  |
| `isValidDate(value)`    | a `Date` holding a time, not `new Date('junk')`                                        |

```ts
import { isFiniteNumber, isPlainObject, isValidDate } from '@ts-foundation/core/utils'

isPlainObject({ id: 1 }) // true
isPlainObject(new Date()) // false: a Date, not a plain object
isFiniteNumber(Number('12px')) // false: NaN
isFiniteNumber('1') // false: a string, not converted
isValidDate(new Date('junk')) // false
```

An array, a built-in, a class instance and an object from another realm (`vm`) are not plain objects; any object
that is not an array is `isObject(value) && !Array.isArray(value)`. To convert text into numbers, booleans or dates,
use `@ts-foundation/schema`.

### Case conversion

| Function             | What it does                                                             |
|----------------------|--------------------------------------------------------------------------|
| `toSnakeCase(value)` | `userId` → `user_id`, `HTTPServer` → `http_server`; typed by `SnakeCase` |
| `toCamelCase(value)` | `user_id` → `userId`, `v2_api` → `v2Api`; typed by `CamelCase`           |
| `toKebabCase(value)` | `requestId` → `request-id`, `user_id` → `user-id`; typed by `KebabCase`  |

```ts
import { toCamelCase, toSnakeCase } from '@ts-foundation/core/utils'

toSnakeCase('HTTPServer') // 'http_server'
toCamelCase('v2_api') // 'v2Api'
toCamelCase(toSnakeCase('DB_HOST')) // 'dbHost'
```

A round trip is no identity: `userID` → `user_id` → `userId`. A leading, trailing or doubled `_` is kept.

### JSON helpers

| Function                    | What it does                                                                           |
|-----------------------------|----------------------------------------------------------------------------------------|
| `fromJson(value, factory?)` | `JSON.parse` that returns `undefined` instead of throwing; `factory` builds the result |
| `toJson(value)`             | `JSON.stringify` that returns `undefined` instead of throwing                          |

For a deep copy, use `structuredClone`.

### Projection functions

`projection`, `immutable` and `switchSchema` return what the [projection types](#projections) describe: data
fields only, built-ins kept as they are, and only an object's own fields counted. `pick` and `omit` keep every own
field they select, functions included, as `Pick` and `Omit` type them.

| Function                     | What it does                                                           |
|------------------------------|------------------------------------------------------------------------|
| `projection(data)`           | deep copy of the data fields, keys sorted, sharing nothing with `data` |
| `immutable(data)`            | deep copy of the data fields, frozen at every level                    |
| `switchSchema(data, schema)` | renames fields by a `{ from: to }` schema, dropping unmapped ones      |
| `flipSchema(schema)`         | swaps the keys and values of a schema; the result is frozen            |
| `pick(data, keys)`           | a new object of the fields named by `keys`                             |
| `omit(data, keys)`           | a new object of the fields but `keys`                                  |

```ts
import { omit, pick, projection, switchSchema } from '@ts-foundation/core/utils'

class User {
  id = 1
  name = 'Ann'
  created = new Date(0)
  save (): void {}
}

const data = projection(new User()) // { created: Date, id: 1, name: 'Ann' }
const row = switchSchema(data, { created: 'created_at', id: 'user_id' } as const) // { created_at: Date, user_id: 1 }
const picked = pick(data, ['id']) // { id: 1 }
const rest = omit(data, ['created']) // { id: 1, name: 'Ann' }
```

Like the projection types, these functions see what JavaScript sees: getters defined in a class are skipped, and
TypeScript `private` / `protected` fields are copied. Use `#private` for fields that must never be projected.
`projection` and `immutable` take a tree: data that contains itself throws `TypeFailure`.

### Stopwatch

A lap timer on `performance.now()`: `lap(label)` records the time since the previous lap and starts the next one.
It logs nothing and holds no timer; the laps come back as data or as a table for a terminal.

| Member            | What it gives                                                                 |
|-------------------|-------------------------------------------------------------------------------|
| `lap(label?)`     | records the lap in progress and starts the next one; returns the stopwatch    |
| `laps`            | the laps as frozen `{ index, label, ms }`                                     |
| `lap_ms`          | the time of the lap in progress                                               |
| `total_ms`        | the time since the start, the lap in progress included                        |
| `summary()`       | a frozen `{ laps, total_ms }` for a log entry                                 |
| `beautify(args?)` | the laps as an aligned table string, `{ colors }` forcing ANSI colours on/off |
| `reset()`         | drops the laps and restarts the clock; returns the stopwatch                  |

```ts
import { Stopwatch } from '@ts-foundation/core/utils'

const stopwatch = new Stopwatch()

await fetchReport()
stopwatch.lap('fetch')

await saveReport()
stopwatch.lap('save')

logger.info('report saved', stopwatch.summary())

console.log(stopwatch.beautify())
// #  Label       ms     %
// 0  fetch  1234.57  82.2
// 1  save    268.10  17.8
//    total  1502.67
```

Times are in milliseconds and not rounded; `beautify` shows two decimals. Its colours follow `NO_COLOR`,
`FORCE_COLOR` and whether the standard output is a TTY, unless `colors` is given.

## Exceptions

Every failure gets one typed shape: an `Error` with a stable `code`, an `http_status` to answer with and a
`message`. The code is the public identifier a client switches on, and tells it what went wrong without saying
where; the message describes the problem for logs and developers.

```ts
import { IssueCode, NotFoundFailure } from '@ts-foundation/core/exceptions'
// or from the root: import { IssueCode, NotFoundFailure } from '@ts-foundation/core'

const failure = new NotFoundFailure({ sender: 'UserRepository', method: 'find', args: { id } })

failure.code === IssueCode.NotFound // '2.4'
failure.http_status // 404
```

### Classes

Each class answers with the status right for the caller, so a handler answers `issue.http_status`:

| Class                                                  | Code                | Status   | Meaning                                              |
|--------------------------------------------------------|---------------------|----------|------------------------------------------------------|
| `RejectIssue`                                          | `1.0`               | 500      | an operation the library declined to run or finish   |
| `OperationCanceledIssue`                               | `1.2`               | 503      | the caller's signal aborted it, or `dispose` did     |
| `OperationAbortedIssue`                                | `1.3`               | 409      | a `Single({ error: true })` call skipped             |
| `OperationThrottledIssue`                              | `1.4`               | 429      | a `Throttle` or `Concurrency` call not started       |
| `OperationTimedOutIssue`                               | `1.5`               | 504      | a `Timeout` deadline reached                         |
| `ValidationFailure`                                    | `2.1`               | 400      | values that failed validation, `issues` listing them |
| `NilResultFailure`, `ConditionFailure`, `EmptyFailure` | `2.2`, `2.3`, `2.6` | 500      | a value that is nil, fails a condition or is empty   |
| `NotFoundFailure`                                      | `2.4`               | 404      | what the caller asked for does not exist             |
| `ConflictFailure`                                      | `2.5`               | 409      | it conflicts with the current state                  |
| `RuntimeFailure`, `TypeFailure`                        | `2.7`, `2.7.1`      | 500      | a failure of the code, a value of the wrong type     |
| `UnauthorizedFailure`, `ForbiddenFailure`              | `3.1`, `3.2`        | 401, 403 | not authenticated, not allowed                       |
| `UpstreamFailure`                                      | `3.3`               | 502      | a service this one calls answered with an error      |
| `UpstreamUnavailableFailure`, `UpstreamTimeoutFailure` | `3.3.1`, `3.3.2`    | 503, 504 | it is unavailable or rate limits, it timed out       |
| `ConnectionFailure`                                    | `4.1`               | 503      | a connection failed, with no response                |
| `DatabaseFailure`, `StoreFailure`                      | `4.2`, `4.3`        | 500      | a database error, a shared-mode store failing        |

Rejects extend `RejectIssue`; failures extend `FailureInstance` and also carry `sender`, `method` and `args`,
so a log line says where the failure happened and with which input. Every class accepts the same constructor
args, each overriding its default; `undefined` keeps the default. `RejectIssue` itself is a reject built from args;
`FailureInstance` takes a code, a status and a message, all given, as the base of a custom failure. An error that is
not an issue, caught by `TryCatch`, `Resolve.toIssue` or `Output.fromError`, becomes a `RuntimeFailure` keeping it as
`cause`.

| Field         | Default                              |
|---------------|--------------------------------------|
| `name`        | the class name                       |
| `message`     | the class's sentence (`'Not found'`) |
| `code`        | the class's `IssueCode`              |
| `http_status` | the class's status                   |
| `cause`       | none; the error this one wraps       |

### Keeping the original error

Pass the error you wrap as `cause`. It stays on the issue with its own stack, and Node prints both; `cause` is
not serialized, so `JSON.stringify` gives the same fields with or without one.

```ts
import { DatabaseFailure } from '@ts-foundation/core/exceptions'

try {
  await db.query(sql)
} catch (e) {
  throw new DatabaseFailure({ message: 'Query failed', cause: e, sender: 'UserRepository', method: 'find' })
}
```

### Recognizing issues

`isIssue(value)` and `isFailure(value)` are type guards. Unlike `instanceof`, they also recognize issues
created by another copy of the package, such as its ESM and CJS builds loaded side by side.

```ts
import { isFailure } from '@ts-foundation/core/exceptions'

if (isFailure(e)) logger.error(e.message, { code: e.code, sender: e.sender, method: e.method })
```

### Codes

`IssueCode` holds the library's codes as `scope.code[.sub]`: `code` counts within the scope and `sub` names a
subclass, so a prefix matches a family (`3.3` and `3.3.1`, any upstream failure). A code says what went wrong,
`http_status` how to answer. A code the library stops using is retired, never given to another meaning, so a
client's switch keeps working. `IssueScope` names the scopes, `HttpStatus` the HTTP statuses, and
`typeofIssueCode(value)` tells whether a string is a library code. `issueReasonDecode('2.7.1')` gives
`[2, 7, 1]`.

### Custom codes

Scopes 0–9 belong to the library; custom codes start at scope 10. `defineIssueCodes` checks the format, the
scope and duplicates within the set, throws a `RangeError` on a mistake, and freezes the set. `issueArgs`
builds a class's constructor args the same way the library classes do: its own code, status and message, each
overridden by an arg that is not `undefined`. A finer kind of a library class, such as an API key that failed
authentication, is a class of your own with a code of your own.

```ts
import {
  Checkbox,
  defineIssueCodes,
  FailureInstance,
  FailureInstanceConstructorArgs,
  HttpStatus,
  issueArgs,
  ObjectValues,
  UnauthorizedFailure,
} from '@ts-foundation/core'

export const AppIssueCode = {
  ApiKeyRejected: '10.1',
  PaymentDeclined: '10.2',
} as const

defineIssueCodes(AppIssueCode)

export type AppIssueCode = ObjectValues<typeof AppIssueCode>

export class PaymentDeclinedFailure extends FailureInstance {

  readonly name: string = 'PaymentDeclinedFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs({
      code: AppIssueCode.PaymentDeclined,
      http_status: HttpStatus.PaymentRequired,
      message: 'Payment declined',
    }, args))
  }

}

export class ApiKeyRejectedFailure extends UnauthorizedFailure {

  readonly name: string = 'ApiKeyRejectedFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs({
      code: AppIssueCode.ApiKeyRejected,
      http_status: HttpStatus.Unauthorized,
      message: 'API key rejected',
    }, args))
  }

}
```

`isCodeOf(AppIssueCode, value)` is the guard for a custom set.

### Exhaustive switches

`NeverError` takes a `never` value, so a `switch` that misses a case does not compile:

```ts
import { NeverError } from '@ts-foundation/core/exceptions'

switch (kind) {
  case 'a': return 1
  case 'b': return 2
  default: throw new NeverError(kind)
}
```

## Operators

The [exceptions](#exceptions) at the call site: guards that throw the matching failure, conversion of anything
caught into an issue, a result-or-failure value, and HTTP error mapping. Every conversion accepts any caught
value (`unknown`) and keeps it as the issue's `cause`.

```ts
import { Http, Output, Resolve, Value } from '@ts-foundation/core/operators'
// or from the root: import { Http, Output, Resolve, Value } from '@ts-foundation/core'
```

### Value

Guards of one argument for promise chains: each returns its value or throws an issue.

| Guard            | Returns                                           | Default issue      |
|------------------|---------------------------------------------------|--------------------|
| `present(value)` | `value`, without `null` / `undefined` in its type | `NilResultFailure` |
| `nonEmpty(list)` | the array, with its own type                      | `EmptyFailure`     |
| `first(list)`    | the first element, as is                          | `EmptyFailure`     |
| `last(list)`     | the last element, as is                           | `EmptyFailure`     |
| `truthy(value)`  | `value` when truthy: `true` for a `boolean`       | `ConditionFailure` |
| `falsy(value)`   | `value` when falsy: `false` for a `boolean`       | `ConditionFailure` |

- `Value.or(issue)` gives the same six guards throwing `issue()`, called only on failure.
- `Value.canceled` gives them throwing `OperationCanceledIssue`: a chain with nothing to do ends as a cancel, which
  `TryCatch` and `Resolve.canceledOrThrow` keep quiet.
- `truthy` and `falsy` judge by JavaScript truthiness, `Boolean(value)`: `'false'`, `'0'` and an invalid `Date` are
  truthy, `NaN` falsy. Read text flags with `schema`'s `Field.Boolean`.
- `nonEmpty`, `first` and `last` fail on an empty array, `null`, `undefined` or a value that is not an array;
  `first` and `last` do not check the element: a nil element comes back as is.
- `Value.asPartial(value?)` returns `value`, or `{}` when it is `undefined`.

```ts
const user = await repository
  .findOne(id)
  .then(Value.or(() => new NotFoundFailure({ message: 'user not found' })).present)

await repository
  .exists({ where: { event_id } })
  .then(Value.or(() => new ConflictFailure()).falsy)

const rows = await query().then(Value.canceled.nonEmpty)
const head = Value.first(rows)
```

### Resolve

| Function             | What it does                                                                                |
|----------------------|---------------------------------------------------------------------------------------------|
| `toIssue(e)`         | an issue as is, a cancel included; anything else as a `RuntimeFailure` with `e` as `cause` |
| `throwIssue(e)`      | throws `toIssue(e)`                                                                        |
| `canceledOrThrow(e)` | returns on an `OperationCanceledIssue`, throws anything else as `toIssue(e)`               |
| `asVoid`             | drops a result in a promise chain                                                          |

`toIssue` keeps any issue as it is; `Output.fromError` keeps a cancel as the output's cancel and wraps an issue that
is not a failure. In `TryCatch`, `resolve` receives the issue already, and leaving it out throws that issue as is.

```ts
await sync()
  .then(Resolve.asVoid)
  .catch(Resolve.canceledOrThrow)
```

### Output

`Output<T>` holds a `result`, a `failure` (a `Failure`, with its stack and `cause`), or both, for code that returns a
failure instead of throwing it; or a `cancel`, the canceled operation it caught. `Out<T>` is `Promise<Output<T>>`.

| Function                                | What it does                                                                                         |
|-----------------------------------------|------------------------------------------------------------------------------------------------------|
| `from(result)`, `empty()`               | an output holding `result`, or `undefined`                                                           |
| `failure(failure)`, `canceled(cancel?)` | an output holding a failure, or a cancel (a new `OperationCanceledIssue` when left out)              |
| `fromError(e)`                          | a cancel → kept; a failure → kept; another issue → `FailureInstance`; else `RuntimeFailure`          |
| `orThrowFailure(output)`                | throws the cancel, as caught, or the failure; otherwise returns the output                           |
| `resultOrThrowFailure(output)`          | throws the cancel, as caught, or the failure; otherwise returns the result, typed `T`                |
| `voidOrThrowFailure(output)`            | throws the failure; otherwise, a cancel included, returns nothing                                    |
| `getResult(output)`, `wrap`             | read the result; `Method.Return`'s `wrap` for an output                                              |

- `failure`, `canceled` and `fromError` give an `Output<never>`, which fits any `Out<T>`, so `.catch(Output.fromError)`
  closes a chain; `empty()` gives an `Output<undefined>`, which fits `Out<T | undefined>`, not `Out<T>`.
- `new Output({ result, failure })` builds an output holding a result, a failure, or both, such as a found entity
  with the conflict it causes; one holding nothing does not compile.
- A cancel is rethrown as the same object, which `TryCatch` and `Resolve.canceledOrThrow` keep quiet;
  `voidOrThrowFailure` returns on it, so a chain ended early as nothing to do ends at the method returning `OutEmpty`.

```ts
const load = (id: number): Out<User> => repository
  .findOne(id)
  .then(Output.from)
  .catch(Output.fromError)

const user = Output.resultOrThrowFailure(await load(1))
```

### Http

| Function                 | What it does                                                                         |
|--------------------------|--------------------------------------------------------------------------------------|
| `isSuccess(response)`    | `200 <= status < 300`                                                                |
| `responseData(response)` | `response.data`                                                                      |
| `fromError(e)`           | an issue as is; else the failure for an HTTP client error, keeping it as `cause`     |
| `throwFailure(e)`        | throws `fromError(e)`                                                                |
| `issueOf(e)`             | the failure for an HTTP client error, a failure as is, `undefined` for anything else |

`fromError` reads `e.response` (`{ status, data }`, the shape axios and similar clients use):

| Error                                   | Issue                              |
|-----------------------------------------|------------------------------------|
| status 408, 504                         | `UpstreamTimeoutFailure` (504)     |
| status 429, 503                         | `UpstreamUnavailableFailure` (503) |
| any other status                        | `UpstreamFailure` (502)            |
| no response (the request never got one) | `ConnectionFailure`                |
| already an issue                        | returned as is                     |

The upstream's status is the upstream's fault, never the caller's: it goes in `args` with the message and the
response data (`{ status, message, data? }`), and the failure answers with its own status. An issue thrown earlier in
the chain, such as the cancel of `Value.canceled`, passes `throwFailure` as it is.

```ts
const user = await client
  .get<User | null>(`/users/${ id }`)
  .then(Http.responseData)
  .then(Value.present)
  .catch(Http.throwFailure)
```

`issueOf` is an `IssueTransformer`: it converts an HTTP client's error, one with a `response` or a `request`, and
leaves anything else to the next transformer.

```ts
TsFoundation.setTransformers({ transformers: [Http.issueOf] }) // every TryCatch of the scope

class Users {

  @Method.TryCatch({ transform: [Http.issueOf] }) // one method
  async find (id: string): Promise<User> { … }

}
```

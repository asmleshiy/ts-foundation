# @ts-foundation/core

TypeScript foundation library. Each feature is a subpath export and is also re-exported from the root.

| Subpath                          | Feature                                                        | Status |
|----------------------------------|----------------------------------------------------------------|--------|
| `@ts-foundation/core/types`      | Utility types and projections                                  | ready  |
| `@ts-foundation/core/utils`      | Runtime helpers                                                | ready  |
| `@ts-foundation/core/exceptions` | Typed issues and failures with stable codes                    | ready  |
| `@ts-foundation/core/operators`  | Value guards, error conversion, results and HTTP error mapping | ready  |
| `@ts-foundation/core/decorators` | Method and function decorators, scopes and shared mode         | ready  |
| `@ts-foundation/core/stores`     | Store interfaces and memory stores                             | ready  |
| `@ts-foundation/core/lifecycle`  | Setup, scopes and shutdown                                     | ready  |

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

| Function                  | `true` when `value` is                                                                 |
|---------------------------|----------------------------------------------------------------------------------------|
| `isObject(value)`         | an object, not `null`: arrays, `Date`, `Map` and class instances included; no function |
| `isPlainObject(value)`    | an object with the prototype `Object.prototype` or `null`: a literal, a parsed JSON    |
| `isStandardSchema(value)` | a Standard Schema: an object or a function, as an ArkType type, carrying `~standard`   |
| `isFiniteNumber(value)`   | a number other than `NaN`, `Infinity` and `-Infinity`                                  |
| `isValidDate(value)`      | a `Date` holding a time, not `new Date('junk')`                                        |

```ts
import { isFiniteNumber, isPlainObject, isStandardSchema, isValidDate } from '@ts-foundation/core/utils'

isPlainObject({ id: 1 }) // true
isPlainObject(new Date()) // false: a Date, not a plain object
isFiniteNumber(Number('12px')) // false: NaN
isFiniteNumber('1') // false: a string, not converted
isValidDate(new Date('junk')) // false
isStandardSchema(type('string')) // true: an ArkType type, a function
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
| `BulkFailure`                                          | `2.8`               | 500      | a batch's entries that failed, listed in `failed`    |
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
is not a failure. In `TryCatch`, `resolve` receives the issue already, then the call's arguments, and leaving it out
throws that issue as is.

`TryCatch` infers the arguments' type from `logging.args`, `resolve` and `transform`, not from the method. When they
take different arguments, TypeScript can settle on the shorter list and reject the longer one, so a one-argument
`logging.args` beside a two-argument `resolve` fails on `resolve`. Let each take every argument, or name them:
`@Method.TryCatch<[LoginArgs, string], Session>({ … })`.

```ts
await sync()
  .then(Resolve.asVoid)
  .catch(Resolve.canceledOrThrow)
```

```ts
class Profiles {

  @Method.TryCatch({
    resolve: (e, id: string) => {
      if (e instanceof NotFoundFailure) return Profile.guest(id)

      throw new UpstreamFailure({ args: { id }, cause: e })
    },
  })
  async find (id: string): Promise<Profile> { … }

}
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

A transformer also takes the call's context, `{ method, params, sender }`, so the issue it builds can carry the input
the failure happened with: a vendor's "The specified key does not exist" names neither the bucket nor the key.
`params` are the arguments as `TryCatch` received them; `IssueTransformer<P>` types them, and a transformer typed for
other arguments than the method's fails to compile. The scope's transformers serve every method, so they read
`params` as `unknown[]`; one taking the error alone, as `Http.issueOf` does, is a transformer too.

```ts
const storeIssueOf: IssueTransformer<[SendArgs]> = (e, { method, params: [{ bucket, key }], sender }) =>
  e instanceof NoSuchKey
    ? new NotFoundFailure({ args: { bucket, key }, cause: e, method, sender })
    : undefined

class Bucket {

  @Method.TryCatch({ transform: [storeIssueOf] })
  private async send (args: SendArgs): Promise<StoredObject> { … }

}
```

## Decorators

Cross-cutting behaviour of a method, such as caching, one run at a time, retries, rate and concurrency limits,
batching, timeouts, error handling and tracing, goes on its declaration instead of being written in every method.

```ts
import { Method } from '@ts-foundation/core/decorators'

class Client {

  @Method.Retry({ count: 3 })
  @Method.Timeout({ timeout_ms: 2_000 })
  async fetch (id: string): Promise<Data> { … }

  @Method.Instance()
  connection (): Connection { … }

}
```

- Every decorator works with standard decorators and with `experimentalDecorators`. A sync method under an async-only
  decorator fails to compile.
- Stacked decorators apply top down: the upper one wraps the ones below.
- The wrapper keeps the method's name, so stacks and logs show `fetch`.
- State lives in the decorator, never on the instance: per instance for `Single`, `Instance`, `HashTable`, `Once`,
  `Bulk`, `Interval`, `Cron` and `BroadcastListener` (per class for a static method); per decorated method for
  `Throttle`, `Concurrency` and `Timeout`.
- Misuse found at runtime, such as invalid args or a `by` value that is not a string, throws `TypeFailure`.

### Method decorators

| Decorator                        | Methods    | What it does                                                        |
|----------------------------------|------------|---------------------------------------------------------------------|
| `Args({ of })`                   | any        | validates or maps the arguments; issues in one `ValidationFailure`  |
| `Broadcast({ channel })`         | async      | publishes the result on a channel of the bus store                  |
| `BroadcastListener({ channel })` | any        | calls the method with each message of `channel`                     |
| `Bulk()`                         | async      | batches the entries of every call; one call per batch               |
| `Concurrency({ limit })`         | async      | at most `limit` calls at once; the others wait, first in first out  |
| `Cron({ at })`                   | `(signal)` | runs the method at the times of a cron expression                   |
| `Dedupe({ key \| entries })`    | async      | skips a call, or batch entries, already handled within `ttl_ms`     |
| `Delay()`                        | async      | waits a fixed or random time before each call                       |
| `Filter({ if })`                 | async      | runs the method only when `if` is `true`, else resolves `undefined` |
| `HashTable()`                    | any        | caches results by the arguments, compared by value                  |
| `Instance()`                     | any        | caches the first result, later arguments ignored                    |
| `Interval({ every_ms })`         | `(signal)` | runs the method every `every_ms` after the previous run settles     |
| `Once()`                         | any        | runs the method until a call succeeds; later calls do nothing       |
| `Retry()`                        | async      | calls again after a failure; a cancel is never retried              |
| `Return({ of })`                 | any        | validates or maps the result; issues in one `RuntimeFailure`        |
| `Single()`                       | async      | one run at a time; a call made meanwhile resolves `undefined`       |
| `Split()`                        | async      | sends a failed batch again in parts; the bad entries to `rejected`  |
| `Tap({ channel \| sink })`       | async      | sends entries picked from the arguments, result or issue; unchanged |
| `Throttle()`                     | async      | at most `limit` starts per `per_ms` window; the others wait         |
| `Timeout({ timeout_ms })`        | async      | rejects with `OperationTimedOutIssue` and aborts its signal         |
| `Trace()`                        | any        | runs each call in a span of the scope's telemetry hook              |
| `TryCatch()`                     | any        | turns an error into an issue, reports it once, resolves the call    |

The table shows the required options; every option is documented on its args type, such as `RetryArgs`.

`Method.forget({ shared, id? })` drops a shared cached result of `Instance` or `HashTable` before its `ttl_ms`;
`Method.forget({ name, id? })` clears the local caches declared with that `name`, in every process sharing a bus
store.

### Functions and classes

`Fn` holds the same decorators as function wrappers: `Fn.Retry({ count: 3 })(fn)` returns a function of `fn`'s type
and name. `Fn.compose(a, b, fn)` applies a stack of wrappers in one call, the first outermost.

```ts
import { Fn } from '@ts-foundation/core/decorators'

export const fetchUser = Fn.compose(
  Fn.Retry({ count: 3 }),
  Fn.Timeout({ timeout_ms: 2_000 }),
  async (id: string): Promise<User> => { … },
)
```

| Class decorator              | What it does                                                                      |
|------------------------------|-----------------------------------------------------------------------------------|
| `Class.StaticInterface<T>()` | checks at compile time that the class's static side implements `T`                |
| `Class.Active()`             | legacy decorators: starts each instance's `Interval`, `Cron`, `BroadcastListener` |

`Broadcast.channel<T>(name)` makes a typed channel for `Method.Broadcast` and `Method.BroadcastListener`; services
sharing a channel use the same name.

### Groups (`by`)

`by` puts a call in a group of its own: a queue, a window, a lock or a cache entry per value. For `Throttle`,
`Concurrency`, `Single` and `HashTable` it takes the method's arguments, `(...params) => string`; for `Bulk` one
entry. A group leaves memory once idle.

### Shared mode

`shared: '<key>'` moves a decorator's state to the store of its kind set on its scope, so every process using the
key sees it. Only async methods can use it.

| Decorator                        | Store        | Held there                      |
|----------------------------------|--------------|---------------------------------|
| `Instance`, `HashTable`          | `CacheStore` | results, for `ttl_ms`           |
| `Single`, `Interval`, `Cron`     | `LockStore`  | a lease, renewed while running  |
| `Dedupe`                         | `LockStore`  | the keys seen, for `ttl_ms`     |
| `Cron` with `catch_up_ms`        | `CacheStore` | the last match taken            |
| `Throttle`                       | `RateStore`  | the window of starts            |
| `Bulk`                           | `QueueStore` | the entries, claimed while sent |
| `Broadcast`, `BroadcastListener` | `BusStore`   | the messages (always shared)    |

A failing store rejects the call with `StoreFailure`, its error as `cause`, except the cache, where it counts as a miss
or a skipped write; a missing store rejects with `TypeFailure`.

### Cancellation

An `AbortSignal` among a call's arguments, bare or as `{ signal }`, cancels it: an aborted call rejects with
`OperationCanceledIssue` instead of waiting in a `Throttle` or `Concurrency` queue, a `Delay`, a `Retry` backoff or a
shared run, and a signal aborted before the call rejects without running the method. `Timeout` passes down a signal
that also aborts at its deadline.

### Batches with a bad entry

An API refusing one entry often fails its whole batch, and `Retry` only sends the same batch again. `Method.Split`,
under `Bulk` and above `Retry`, sends it again in parts:

- an error matching its filter (`where`, `where_not` or `if`) failed the batch as a whole, so it is halved, and halved
  again while it fails, until a single entry still failing is rejected: about 14 calls for one bad entry in 100;
- a `BulkFailure` says which entries failed, each with an issue: one matching `retry` is sent again, any other is
  rejected. `BulkFailure.of({ results, issueOf })` builds one from an API's per-entry results;
- rejected entries go to `rejected(entries, issue)`, and the call resolves; without it, the call rejects with a
  `BulkFailure` listing them. `max_calls` caps the calls per batch, twice its size unless set.

```ts
import { Broadcast, Fn, Method } from '@ts-foundation/core/decorators'

// a 4xx: the API refused what it was sent
const isRefusedByData = (e: unknown): boolean =>
  e instanceof UpstreamFailure && Number((e.args as { status?: number } | undefined)?.status) < 500

const DeadLetters = Broadcast.channel<DeadLetter<Event>>('analytics.dead-letters')

const deadLetters = Fn.compose(
  Fn.TryCatch({ logging: { args: (entries: Event[]) => ({ count: entries.length }) } }),
  Fn.Broadcast({ channel: DeadLetters }),
  async (entries: Event[], issue: Issue): Promise<DeadLetter<Event>> => ({
    code: issue.code,
    entries,
    message: issue.message,
  }),
)

class Analytics {

  @Method.Bulk<Event>({ amount: 100, shared: 'analytics.events' })
  @Method.TryCatch({ logging: true })
  @Method.Split<Event>({
    if: isRefusedByData,
    rejected: deadLetters,
    retry: { where: [UpstreamUnavailableFailure] },
  })
  @Method.Retry({ where: [ConnectionFailure, UpstreamUnavailableFailure] })
  @Method.TryCatch({ transform: [esBulkIssueOf] })
  async send (events: Event[]): Promise<void> { … }

}
```

- Parts go one after another, in the batch's order. A part sent again assumes the failed call took none of it, so the
  API must accept a repeated entry, as `Bulk` delivers at least once already.
- `rejected` is a function of its own, not a method: decorator args are read when the class is defined, so `this` in
  them is not an instance. A `BroadcastListener` with a `group` gets each dead letter at least once, even while down.
- The message carries the issue's `code` and `message`: messages are JSON, and an issue's `message` is not enumerable.
- If `rejected` throws, the rest of the batch is still sent, then the call rejects with its error; a shared `Bulk`
  removes the entries all the same.

### Entries for analytics

`Method.Tap` sends what you pick from each call to a channel or a sink, leaving the call as it is: `in` picks from the
arguments before the method runs, `out` from the result once it resolves, `error` from the issue once it rejects.
Each entry is `{ kind, data, call_id, sender, method }`, `call_id` pairing a call's `in` with its `out` or `error`.

```ts
import { Broadcast, Method, TapEntry } from '@ts-foundation/core/decorators'

type OrderIn = { sku: string; user_id: string }
type OrderOut = { order_id: string; total: number }
type OrderError = { code: string }

const OrderJournal = Broadcast.channel<TapEntry<OrderIn, OrderOut, OrderError>>('orders.journal')

class Orders {

  @Method.Tap({
    channel: OrderJournal,
    error: (issue: Issue): OrderError => ({ code: issue.code }),
    in: (input: OrderInput, user: User): OrderIn => ({ sku: input.sku, user_id: user.id }),
    out: (order: Order): OrderOut => ({ order_id: order.id, total: order.total }),
  })
  async place (input: OrderInput, user: User): Promise<Order> { … }

}
```

- A pick returning `undefined` sends nothing, so a pick also samples or filters. Nothing is sent for a canceled call.
- `channel` publishes each entry as `Broadcast` does, as JSON: picks return plain data. A listener with a `group` may
  get an entry twice; `call_id` with `kind` is what it dedupes on. `sink` takes each entry for anything else.
- A failing pick, sink or publish is reported at `error` and never fails the call.
- Entries go in the background, adding no latency; `TsFoundation.dispose()` waits for those in flight. With
  `await: true`, the method waits for the `in` entry and the call for the `out` or `error` one.
- Name the picks' parameter types: the entry's type is then inferred from what they return, and a channel that
  cannot take those entries does not compile. `Method.Tap<[OrderInput, User], Order>({ … })` types the picks'
  arguments but leaves the entries unchecked; `Method.Tap<[OrderInput, User], Order, OrderIn, OrderOut, OrderError>`
  checks them too.

### Scheduled runs

`Method.Cron` runs a method at the times of a five-field cron expression. `at` may also be a list, one timeline
running at the earliest match of any, or a function read while it runs, so a schedule from config or a flag changes
without a restart.

```ts
import { Method } from '@ts-foundation/core/decorators'

class Reports {

  @Method.Cron({
    at: '0 3 * * *',
    catch_up_ms: 6 * 3_600_000,
    shared: 'reports.nightly',
    tz: 'UTC',
  })
  static async nightly (signal?: AbortSignal): Promise<void> { … }

  @Method.Cron({ at: ['0 9 * * MON-FRI', '0 11 * * SAT,SUN'] })
  static async digest (): Promise<void> { … }

  @Method.Cron({ at: () => ({ at: config.sweep.at, tz: config.sweep.tz }) })
  @Method.Filter({ if: () => !holidays.has(today()) })
  static async sweep (): Promise<void> { … }

}
```

- `catch_up_ms` (with `shared`) makes up a missed run: the match a run takes is recorded in the scope's `CacheStore`,
  and on start, or after a run that outlasted later matches, the latest match passed since runs once, at once, when
  it is within `catch_up_ms` of now. Older matches are recorded as a `missed` run instead. A failed run counts as
  taken; with no record yet, or after renaming `shared`, nothing is caught up.
- A window longer than the gap between matches always catches up, still once; one under half the gap keeps a
  caught-up run from landing just before the next match. Processes' clocks should agree within the window.
- A list runs a moment two expressions share once. A function returns an expression, a list, or `{ at, tz }` with
  one zone for the whole list; it is read before each wait and at least once a minute. An invalid value is reported
  and the last valid schedule kept; an empty list pauses the method. During a rolling deploy, processes may briefly
  read different schedules.
- `Method.Filter` under `Cron` skips runs, on holidays say; `Method.Delay({ delay_ms, max_delay_ms })` under it
  spreads jobs that share a time.

### Repeats skipped

`Method.Dedupe` skips what was already handled within `ttl_ms`: a message a `BroadcastListener` with a `group` gets
twice, a redelivered webhook, a retried queue entry. `key` dedupes a whole call; `entries` the entries of a batch,
the first parameter, the method getting only those not seen.

```ts
import { Method } from '@ts-foundation/core/decorators'

class Billing {

  @Method.BroadcastListener({
    channel: OrderPlaced,
    group: 'billing',
  })
  @Method.Dedupe({
    key: (message: OrderPlacedMessage) => message.order_id,
    shared: 'orders.placed',
    ttl_ms: 86_400_000,
  })
  async onPlaced (message: OrderPlacedMessage): Promise<void> { … }

  @Method.Dedupe({
    entries: (event: AnalyticsEvent) => event.id,
    shared: 'analytics.sent',
    ttl_ms: 86_400_000,
  })
  async send (events: AnalyticsEvent[]): Promise<void> { … }

}
```

- A repeat resolves to `undefined` without running, or with `error: true` rejects with `OperationAbortedIssue`; a
  batch with no entry left does the same. A repeat made while the first call still runs is skipped too.
- A call that fails or is canceled frees its keys, so a retry runs; a successful one keeps them for `ttl_ms` from
  when it took them, so make the window well over a call's length.
- With `shared`, keys live in the `LockStore`, stored as `{ name: shared, id: 'dedupe:<key>' }`: the first process
  to take a key handles it. Without it, they live in the process, per instance; `max_keys` caps them.
- `Dedupe.forget({ key, shared })` frees a shared key before its `ttl_ms`, so the next call or entry with it runs: a
  message to handle again by hand, a call that resolved but must be redone. It takes the plain key and needs a lock
  store with the optional `delete`, as the memory and Redis stores have.
- Put it above `Split`, whose parts are not repeats, and above `Retry`. With `Bulk`, `key` on the call feeding it
  keeps repeats out of the batch.
- A `shared` name is one piece of state: reuse it only where calls should share it, and give each service its own
  key prefix on a shared Redis.

### Calls one at a time

`Method.Concurrency({ limit: 1 })` on a method that takes a function gives one queue, first in first out, to every
caller that goes through it. Each call waits for the one before it to settle.

```ts
import { Method } from '@ts-foundation/core/decorators'

class Billing {

  async charge (args: ChargeArgs): Promise<Receipt> {
    return this.serial(() => this.gateway.charge(args))
  }

  async refund (args: RefundArgs): Promise<Receipt> {
    return this.serial(() => this.gateway.refund(args))
  }

  @Method.Concurrency({ limit: 1 })
  private async serial<T> (fn: () => Promise<T>): Promise<T> {
    return fn()
  }

}
```

With `by`, there is one queue per value: calls for one user run one at a time, while different users run in parallel.

```ts
@Method.Concurrency({
  by: (key: string) => key,
  limit: 1,
})
private async serial<T> (key: string, fn: () => Promise<T>): Promise<T> {
  return fn()
}

// await this.serial(args.user_id, () => this.gateway.charge(args))
```

Classes that share the queue inject one class holding it. Without a class, `Fn.Concurrency` gives a function with its
own queue, of the same generic type:

```ts
import { Fn } from '@ts-foundation/core/decorators'

export const serial = Fn.Concurrency({ limit: 1 })(
  async <T>(fn: () => Promise<T>): Promise<T> => fn(),
)
```

- `timeout_ms` caps the wait; a call not started in time throws `OperationThrottledIssue`, at once with `0`.
- A call still waiting stops with `OperationCanceledIssue` when its signal aborts or `TsFoundation.dispose()` runs.
- A function run by `serial` that calls `serial` again waits behind itself; set `timeout_ms` where that can happen.
- The order holds in one process. Across processes, `Method.Single({ shared, by })` runs one call at a time per key
  and skips the calls made meanwhile, with no queue.

## Stores

What the decorators' shared mode needs from an external store, as small async interfaces, with an in-memory
implementation of each. Redis adapters are in [`@ts-foundation/redis`](../redis).

```ts
import { TsFoundation } from '@ts-foundation/core/lifecycle'
import { MemoryCacheStore, MemoryLockStore } from '@ts-foundation/core/stores'

TsFoundation.setStore({
  cache: new MemoryCacheStore(),
  lock: new MemoryLockStore(),
})
```

| Interface    | Methods                                   | Memory store       |
|--------------|-------------------------------------------|--------------------|
| `CacheStore` | `get`, `set`, `delete`                    | `MemoryCacheStore` |
| `LockStore`  | `acquire`, `extend`, `release`, `delete`? | `MemoryLockStore`  |
| `RateStore`  | `take`                                    | `MemoryRateStore`  |
| `QueueStore` | `push`, `claim`, `extend`, `ack`          | `MemoryQueueStore` |
| `BusStore`   | `publish`, `subscribe`                    | `MemoryBusStore`   |

- Every method takes one args object of its own named type, such as `CacheSetArgs` or `LockAcquireArgs`.
- A key is `{ name, id? }`: `name` is the decorator's `shared` key, `id` the entry or the `by` group. The adapter
  builds the physical key from it.
- Values cross the interfaces as strings: core encodes them as JSON, so a cached object is a copy, a `Date` comes
  back as a string, and a value JSON cannot encode is not stored.
- The application owns the store connections: `TsFoundation.dispose` does not close them.
- `LockStore.delete` is optional: it frees a lock whoever holds it, and only `Dedupe.forget` needs it.
- The memory stores keep state in one process; they suit tests and a single-process application.

## Lifecycle

`TsFoundation` configures the library and settles what it holds in memory. Its settings belong to a scope: the
global scope, used by every decorator that names none, or one from `TsFoundation.newScope`.

| Member                              | What it does                                                               |
|-------------------------------------|----------------------------------------------------------------------------|
| `setLogger({ logger })`             | the logger, the console until set; `null` reports nothing                  |
| `setStore({ cache, lock, … })`      | the stores it names; `undefined` removes one, the others are kept          |
| `setTelemetry({ telemetry })`       | the telemetry hook, such as `otelTelemetry()`                              |
| `setTransformers({ transformers })` | the transformers `TryCatch` tries on a foreign error                       |
| `setCacheSweep({ every_ms })`       | how often local caches drop expired results, 60 s until set                |
| `reset()`                           | removes all of the above from the global scope                             |
| `newScope({ name })`                | a new scope, configured with the same methods                              |
| `scopes(list)`                      | one logger, hook or transformers for the global scope and each listed one  |
| `dispose(target?)`                  | settles the state in memory: all, or a scope's, an instance's, a wrapper's |

A scope has the same `setLogger`, `setStore`, `setTelemetry`, `setTransformers`, `setCacheSweep` and `reset`, each
returning the scope. A scope without a logger, or without a store of a kind, uses the global scope's. Every decorator
takes `scope`; `scope.Method` and `scope.Fn` hold the decorators with the scope passed to each.

```ts
import { TsFoundation } from '@ts-foundation/core/lifecycle'

export const billing = TsFoundation
  .newScope({ name: 'billing' })
  .setLogger({ logger: billingLogger })

class Invoices {

  @billing.Method.Retry({ count: 3 })
  async send (id: string): Promise<void> { … }

}
```

`dispose` sends buffered `Bulk` batches, cancels the calls queued in `Throttle` and `Concurrency` with
`OperationCanceledIssue` while running calls finish, stops `Interval` and `Cron`, and unsubscribes `BroadcastListener`.
Call it from the shutdown hook:

```ts
process.once('SIGTERM', async () => {
  await TsFoundation.dispose()
  process.exit(0)
})
```

A crash or `SIGKILL` still loses in-memory state; entries that must survive it need a shared `Bulk`.

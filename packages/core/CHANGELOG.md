# @ts-foundation/core

## 0.3.0

### Minor Changes

- [#7](https://github.com/asmleshiy/ts-foundation/pull/7) [`427d6e8`](https://github.com/asmleshiy/ts-foundation/commit/427d6e843b4da5f98084307c130fd51f9c89bccf) Thanks [@asmleshiy](https://github.com/asmleshiy)! - `Method.Cron` and `Fn.Cron` take `catch_up_ms` with `shared`: the match a run takes is recorded in the scope's
  `CacheStore`, and the latest match missed since, while the process was down or a run went on, runs once, at once, when
  it is within the window; older ones are recorded as a `missed` run. `at` may also be a list of expressions, one
  timeline, or a function returning an expression, a list or `{ at, tz }`, read while the method runs so a schedule
  changes without a restart; an empty list pauses it. `cron.run` events carry `at`, the expression that matched,
  `caught_up: true` on a run made up for a missed match, and the new result `missed`.

- [#7](https://github.com/asmleshiy/ts-foundation/pull/7) [`9d398d4`](https://github.com/asmleshiy/ts-foundation/commit/9d398d48b17d9c6d7ae4ebf985cf3ae404a4b429) Thanks [@asmleshiy](https://github.com/asmleshiy)! - `Method.Dedupe` and `Fn.Dedupe` skip a repeat within `ttl_ms`: `key` dedupes a whole call, `entries` the entries of
  a batch, the first parameter, the method getting a new array of those not seen. A repeat resolves to `undefined`, or
  with `error: true` rejects with `OperationAbortedIssue`; a failed or canceled call frees its keys. With `shared`,
  keys live in the `LockStore` as `{ name: shared, id: 'dedupe:<key>' }`, acquired for `ttl_ms` and never renewed;
  without it, in the process per instance, capped by `max_keys`. Each skip records a `deduped` event with `size`.
  
  `Dedupe.forget({ key, shared })` frees a shared key before its `ttl_ms`. It uses `LockStore.delete`, a new optional
  method that frees a lock whoever holds it; `MemoryLockStore` implements it.

- [#7](https://github.com/asmleshiy/ts-foundation/pull/7) [`c61242a`](https://github.com/asmleshiy/ts-foundation/commit/c61242ae72182a60fb3402def4a827e710627f11) Thanks [@asmleshiy](https://github.com/asmleshiy)! - `Method.Split` and `Fn.Split` send a failed batch again in parts, so one entry an API refuses no longer costs the
  others. On an error matching its filter the batch is halved until each bad entry is alone; on a `BulkFailure`, the
  entries it lists are sent again (`retry`) or rejected by their issues. Rejected entries go to `rejected(entries,
  issue)`, such as an `Fn.Broadcast` dead-letter channel, or the call rejects with a `BulkFailure` of them; `max_calls`
  caps the calls per batch. `BulkFailure` (code `2.8`) lists the failed entries of a batch, each by its index with an
  issue, and `BulkFailure.of({ results, issueOf })` builds one from an API's per-entry results.
  
  With a telemetry hook, `Split` records a `split` event for each part it sends again (`halved` or `retried`) and a
  `split.rejected` event for each group of entries it rejects (`failed` or `max_calls`), with their count.

- [#7](https://github.com/asmleshiy/ts-foundation/pull/7) [`6ab92dd`](https://github.com/asmleshiy/ts-foundation/commit/6ab92dde79d22a666c51dc2e66acd681ddf38f59) Thanks [@asmleshiy](https://github.com/asmleshiy)! - `Method.Tap` and `Fn.Tap` send entries picked from each call to a `Broadcast` channel or a sink, passing the call
  through unchanged: `in` from the arguments, `out` from the result, `error` from the issue, a pick returning
  `undefined` sending nothing. Each entry is a `TapEntry`, `{ kind, data, call_id, sender, method }`. Entries go in
  the background unless `await` is set, and `TsFoundation.dispose()` waits for those in flight; a failing pick, sink
  or publish is reported and never fails the call. Annotated picks infer the entry's type, so a channel that cannot
  take those entries does not compile.

- [#7](https://github.com/asmleshiy/ts-foundation/pull/7) [`3ba5415`](https://github.com/asmleshiy/ts-foundation/commit/3ba541554e6c989be67e1586c17afb09b0f979cf) Thanks [@asmleshiy](https://github.com/asmleshiy)! - `Method.TryCatch` tries the logging levels from `debug` up and reports at the first whose filter matches, so a lower
  level names the exceptions and `error: true` takes the rest: `{ debug: { where: [NotFoundFailure] }, error: true }`.
  Before, the most severe matching level won, so the levels above needed `where_not` lists. A level taking every issue
  (`true` or an empty filter) below a level that is set now throws `TypeFailure` at decoration, so a config written for
  the old order, such as `{ debug: true, error: { where_not: [NotFoundFailure] } }`, fails loudly instead of reporting
  everything at `debug`.

### Patch Changes

- [#7](https://github.com/asmleshiy/ts-foundation/pull/7) [`1b7b662`](https://github.com/asmleshiy/ts-foundation/commit/1b7b662557e6efc2c5181507017eee345a4fd163) Thanks [@asmleshiy](https://github.com/asmleshiy)! - `Method.TryCatch` in a scope without a telemetry hook (`setTelemetry({ telemetry: null })`) no longer marks the issue
  it catches as recorded, so an outer `TryCatch` whose scope has a hook records it as an exception event. Before, the
  event was lost.

## 0.2.0

### Minor Changes

- [#5](https://github.com/asmleshiy/ts-foundation/pull/5) [`8b85c21`](https://github.com/asmleshiy/ts-foundation/commit/8b85c2196df9f7532ad5f9c689d618924f01e258) Thanks [@asmleshiy](https://github.com/asmleshiy)! - Issue transformers take the call's context beside the error: `IssueTransformer<P> = (e, { method, params, sender })`,
  `params` the call's arguments as `Method.TryCatch` received them, so the issue a transformer builds can carry the
  input the failure happened with. `transform` is typed by the method's arguments, a typed transformer inferring them
  and one of other arguments failing to compile; the scope's transformers read `params` as `unknown[]`. A transformer
  taking the error alone, such as `Http.issueOf`, still fits and runs as before. `Fn.TryCatch` passes the wrapper's
  arguments.
  
  Code that calls an `IssueTransformer` itself, `transformer(e)`, now passes the context too:
  `transformer(e, { method, params, sender })`.

- [#5](https://github.com/asmleshiy/ts-foundation/pull/5) [`153ef44`](https://github.com/asmleshiy/ts-foundation/commit/153ef4420e210b5a09d6730f21b2629bbfef891f) Thanks [@asmleshiy](https://github.com/asmleshiy)! - `Method.TryCatch` and `Fn.TryCatch`: `resolve` takes the call's arguments after the issue, `resolve: (e, id: string) => …`,
  so a fallback or a failure of the caller's can use them. A resolver taking the issue alone works as before.

### Patch Changes

- [#5](https://github.com/asmleshiy/ts-foundation/pull/5) [`28ec4a2`](https://github.com/asmleshiy/ts-foundation/commit/28ec4a2ecbe3401ea7bb9405166dcb5b21645d6c) Thanks [@asmleshiy](https://github.com/asmleshiy)! - Every member of the public API objects (`Method`, `Fn`, `Class`, `Broadcast`, `Schema`, `Field`, `FieldAlias`,
  `Config`, `OpenApi`) has a JSDoc of its own, so an editor shows what `Schema.parse` or `Field.OneOf` does on hover;
  `Method`, `Fn` and `Class` members summarise their decorator and link to its full docs.

## 0.1.0

### Minor Changes

- [#1](https://github.com/asmleshiy/ts-foundation/pull/1) [`a92c1d1`](https://github.com/asmleshiy/ts-foundation/commit/a92c1d109cb8847016528559c4f8cf131f1c22e3) Thanks [@asmleshiy](https://github.com/asmleshiy)! - New subpath `@ts-foundation/core/decorators`, also re-exported from the root: cross-cutting behaviour of a method put
  on its declaration.
  
  - `Method`: `Args`, `Broadcast`, `BroadcastListener`, `Bulk`, `Concurrency`, `Cron`, `Delay`, `Filter`, `HashTable`,
    `Instance`, `Interval`, `Once`, `Retry`, `Return`, `Single`, `Throttle`, `Timeout`, `Trace`, `TryCatch`, and
    `Method.forget` to drop a cached result.
  - `Args` and `Return` take a Standard Schema of any library, one that is a function such as an ArkType type included,
    or a function converting the value.
  - Each works with standard decorators and with `experimentalDecorators`; a sync method under an async-only decorator
    fails to compile.
  - `Fn` holds the same decorators as function wrappers, and `Fn.compose` applies a stack of them in one call.
  - `Class.StaticInterface<T>()` checks a class's static side; `Class.Active()` starts the scheduled and listening
    methods of each instance under legacy decorators.
  - `by` gives a call a group of its own: a queue, a window, a lock or a cache entry per value.
  - `shared` moves the state of `Instance`, `HashTable`, `Single`, `Interval`, `Cron`, `Throttle` and `Bulk` to a store
    shared by every process; `Broadcast` and `BroadcastListener` always use the bus store.
  - An `AbortSignal` among a call's arguments cancels it with `OperationCanceledIssue`; `Timeout` passes down a signal
    that also aborts at its deadline.

- [#1](https://github.com/asmleshiy/ts-foundation/pull/1) [`b6039ea`](https://github.com/asmleshiy/ts-foundation/commit/b6039eade54898ce1550445c548db30c973eda2a) Thanks [@asmleshiy](https://github.com/asmleshiy)! - Rebuild the exceptions as the `@ts-foundation/core/exceptions` subpath, also re-exported from the root.
  
  - A smaller catalogue, each class answering with the status right for the caller:
    - `ValidationFailure` answers 400, `NotFoundFailure` 404, `ConnectionFailure` 503, `OperationAbortedIssue` 409;
      the other failures of a value keep 500;
    - `OperationCanceledIssue` answers 503 instead of 400: a call canceled by `dispose` meets a server shutting down,
      and one aborted by the caller's signal has no one reading the answer;
    - `ExistsFailure` is `ConflictFailure` (409), `Http401UnauthorizedFailure` and `Http403ForbiddenFailure` are
      `UnauthorizedFailure` and `ForbiddenFailure`;
    - `UpstreamFailure` (502), `UpstreamUnavailableFailure` (503) and `UpstreamTimeoutFailure` (504) take the
      place of the `Http…Failure` classes for a service this one calls;
    - removed: `OperationFailedIssue`, `CommonFailure`, `InvalidFailure`, `EmptyStringFailure`,
      `EmptyArrayFailure`, `EmptyObjectFailure`, `SdkFailure`, every other `Http…Failure` and `Http401SessionIssue`,
      and the five `Database…Failure` kinds (one `DatabaseFailure` remains); their codes are retired, never given
      to another meaning;
    - default messages are sentences (`'Not found'`); `IssueCode` keys name the meaning (`Unauthorized`,
      `Upstream`) and no longer double as messages.
  - Scope 3 codes count as the other scopes do, the third segment naming a subclass, instead of carrying an HTTP
    status: `UnauthorizedFailure` `3.1`, `ForbiddenFailure` `3.2`, `UpstreamFailure` `3.3`,
    `UpstreamUnavailableFailure` `3.3.1` and `UpstreamTimeoutFailure` `3.3.2`, so `3.3` matches any upstream failure
    by prefix; `3.401`, `3.403`, `3.502`, `3.503` and `3.504` are retired.
  - `ValidationFailure` is `2.1`, the code of the removed `InvalidFailure`, which had the same meaning, instead of
    retiring it.
  - An error that is not an issue, caught by `Method.TryCatch`, `Method.Interval`, `Resolve.toIssue` or
    `Output.fromError`, becomes a `RuntimeFailure` (`2.7`) keeping it as `cause`, instead of a failure under the
    reject code `1.0`.
  - `IssueInstance` is removed: rejects extend `RejectIssue`, which extends `Issue` and keeps its defaults (`1.0`,
    500). `FailureInstance` has no defaults: it takes a code, a status and a message, all given.
  - `http_status` is a `number` on every issue, and `code` is typed `IssueReasonCode` (`scope.code[.sub]`), so a code
    out of format does not compile; `IssueInstanceConstructorArgs` is `IssueConstructorArgs`.
  - `ISSUE_METADATA` and the metadata bag are removed.
  - Renames:
    - `BaseIssue` → `Issue`, `FailureIssue` → `Failure`;
    - the shape types `Issue` → `TIssue`, `Failure` → `TFailure`;
    - `ISSUE_CODE` → `IssueCode`, `HTTP_STATUS` → `HttpStatus`, `ISSUE_SCOPE` → `IssueScope`: each is a frozen
      const and a type of the same name, the union of its values;
    - `IssueScope.Sdk` → `IssueScope.Infrastructure`, the scope of connection, database and store failures; its
      value stays 4.
  - The original error is kept: every constructor accepts `cause`, stored as the error's `cause` with its stack.
    It is not serialized, so `JSON.stringify` output is unchanged.
  - `name` is a string literal per class, so it survives minification (it used to become the mangled class name).
  - A constructor arg passed as `undefined` keeps the default instead of erasing it.
  - `NeverError`'s `name` is `'NeverError'` instead of `'Error'`.
  - New guards `isIssue(value)` and `isFailure(value)` recognize issues across copies of the package, such as
    its ESM and CJS builds loaded side by side, where `instanceof` fails.
  - New: `RuntimeFailure` (`2.7`) and `TypeFailure` (`2.7.1`, under `RuntimeFailure`).
  - Custom codes: scopes 0–9 are reserved for the library. `defineIssueCodes` checks and freezes a custom code
    set, `isCodeOf` guards it, and `issueArgs(defaults, args)` builds a custom class's constructor args from its
    own code, status and message.
  - The abstract `Issue` and `Failure` constructors take the resolved fields, a code, a status and a message
    required, as `issueArgs` returns them.

- [#1](https://github.com/asmleshiy/ts-foundation/pull/1) [`a92c1d1`](https://github.com/asmleshiy/ts-foundation/commit/a92c1d109cb8847016528559c4f8cf131f1c22e3) Thanks [@asmleshiy](https://github.com/asmleshiy)! - New subpath `@ts-foundation/core/lifecycle`, also re-exported from the root: setup, scopes and shutdown.
  
  - `TsFoundation.setLogger`, `setStore`, `setTelemetry`, `setTransformers`, `setCacheSweep` and `reset` configure the
    global scope, the scope of every decorator that names none.
  - `TsFoundation.newScope({ name })` makes a scope of its own, configured with the same methods, for a library, a module
    or a test; `scope.Method` and `scope.Fn` hold the decorators bound to it. `TsFoundation.scopes(list)` sets one
    logger, telemetry hook or transformers on several scopes.
  - `TsFoundation.dispose(target?)` settles what the decorators hold in memory, all of it or a scope's, an instance's or
    a wrapper's: batches are sent, queued calls canceled, scheduled runs and listeners stopped.
  - The `Logger` and `Telemetry` interfaces a logger or a telemetry hook implements.

- [#1](https://github.com/asmleshiy/ts-foundation/pull/1) [`0a1ab4d`](https://github.com/asmleshiy/ts-foundation/commit/0a1ab4d633f92535fa05f71e9d883adf08fb866b) Thanks [@asmleshiy](https://github.com/asmleshiy)! - Rebuild the operators as the `@ts-foundation/core/operators` subpath, also re-exported from the root.
  
  - `Output` and `Http` keep their names and methods; `Resolve` and `Value` keep their names, with renamed or new
    members.
  - `Resolve` names each member by the issue it gives: `fromError` is `toIssue`, `throwError` is `throwIssue`,
    `canceledOrThrowError` is `canceledOrThrow`, with no aliases; `asUndefined` is removed, `asVoid` stays.
  - Every conversion (`Resolve.toIssue`, `Output.fromError`, `Http.fromError`) keeps the original error as
    `cause`, with its stack, and accepts any caught value (`unknown`): `null`, numbers and strings no longer
    crash it or end up as a non-string `message`.
  - Issues and cancels are recognized across copies of the package, such as its ESM and CJS builds loaded side
    by side.
  - `Value` is six guards of one argument for promise chains, each returning its value or throwing an issue:
    - `present` (`NilResultFailure`), `nonEmpty`, `first`, `last` (`EmptyFailure`), `truthy` and `falsy`
      (`ConditionFailure`); `Value.or(issue)` gives the six throwing `issue()`, called only on failure, and
      `Value.canceled` throwing `OperationCanceledIssue`;
    - `nonEmpty`, `first` and `last` fail on an empty array, `null`, `undefined` or a value that is not an array,
      `nonEmpty` returns the array type it is given, `readonly` included, and `first` / `last` return the element
      as is;
    - `truthy` and `falsy` judge by JavaScript truthiness, `Boolean(value)`: text flags such as `'yes'` and `'on'`
      are no longer read, and `'false'` and `'0'` are true; they return the value, `true` / `false` for a `boolean`;
    - `orThrowNilResult`, `voidOrThrowNilResult`, `trueOrThrowCondition`, `falseOrThrowCondition`,
      `orThrowEmptyArray`, `firstOrThrowEmptyArray`, `lastOrThrowEmptyArray`, `notNilOrThrowCanceled`,
      `arrayNotEmptyOrThrowCanceled`, `falseOrThrowCanceled` and `trueOrThrowCanceled` are removed;
    - `asPartial` stays.
  - `Resolve.toIssue` keeps every issue as is, failures included, and returns `Issue`; it used to turn a
    failure into a `RejectIssue` with code `1.0`. Anything else becomes a `RuntimeFailure`, as in `TryCatch`,
    instead of a `RejectIssue`.
  - `Output`:
    - `Output.from` accepts a result of any type;
    - `failure` is the `Failure` class, so a stored failure is rethrown as the same object;
    - `Output.failure`, `Output.fromError` and the new `Output.canceled` give an `Output<never>`, so
      `.catch(Output.fromError)` closes an `Out<T>` chain under `strictNullChecks`;
    - a canceled operation is kept in `cancel` instead of becoming an empty output: `orThrowFailure` and
      `resultOrThrowFailure` rethrow it as caught, `voidOrThrowFailure` returns on it;
    - `resultOrThrowFailure` returns `T`;
    - the constructor takes a result, a failure, both, or a cancel, and refuses an output holding nothing;
    - `fromErrorAsync`, `emptyOrThrowFailure` and `getFailure` are removed.
  - `Http.fromError` answers an upstream's error as the upstream's fault, never the caller's:
    - 408 and 504 give `UpstreamTimeoutFailure` (504), 429 and 503 `UpstreamUnavailableFailure` (503), any other
      status `UpstreamFailure` (502), instead of the class and status of the upstream's status;
    - the upstream's status, the message and the response data go in `args` as `{ status, message, data? }`;
    - an error without a response gives `ConnectionFailure` instead of an `HttpFailure` without a status.
  - `Http.fromError` returns an issue of the library as is, a cancel or a reject included, typed `Issue`, instead of
    wrapping one that is not a failure in a `ConnectionFailure`; `throwFailure` throws it so.
  - `Http.issueOf` gives the failure of an HTTP client's error, as an `IssueTransformer`.
  - `Http.responseDataOrThrowNilResult` (`.then(Http.responseData).then(Value.present)`) and the `HttpError` type are
    removed.

- [#1](https://github.com/asmleshiy/ts-foundation/pull/1) [`a92c1d1`](https://github.com/asmleshiy/ts-foundation/commit/a92c1d109cb8847016528559c4f8cf131f1c22e3) Thanks [@asmleshiy](https://github.com/asmleshiy)! - New subpath `@ts-foundation/core/stores`, also re-exported from the root: what the decorators' shared mode needs from
  an external store.
  
  - The interfaces `CacheStore`, `LockStore`, `RateStore`, `QueueStore` and `BusStore`, each method taking one args
    object of its own type, and the key type `StoreKey` (`{ name, id? }`).
  - An in-memory implementation of each: `MemoryCacheStore`, `MemoryLockStore`, `MemoryRateStore`, `MemoryQueueStore`
    and `MemoryBusStore`.
  - Values cross the interfaces as JSON strings, so a cached object is a copy and a value JSON cannot encode is not
    stored.

- [#1](https://github.com/asmleshiy/ts-foundation/pull/1) [`126359f`](https://github.com/asmleshiy/ts-foundation/commit/126359fd29871021cd192f8323ad6a69a878faef) Thanks [@asmleshiy](https://github.com/asmleshiy)! - Rebuild the utility types as the `@ts-foundation/core/types` subpath, also re-exported from the root.
  
  - The core types keep their names, arguments and behavior. `PercentType` is removed; use `IntRange<0, 101>`.
  - `Falsy` is new: `false | 0 | 0n | '' | null | undefined`, the falsy values with a literal type.
  - The projection types move here from `@ts-foundation/projections`. The four that share a name with a core type
    are under the `Projections` namespace: `Projections.Select`, `Projections.Subtract`, `Projections.Override`,
    `Projections.Extend`. `Projections.Difference`, `Projections.Intersection`, `Projections.Merge`, `Lens`,
    `LensProjection` and `GroupBy` are removed with the functions they typed.
  - Projection types keep data fields only: optional fields stay optional, optional methods are dropped, a
    function-or-data field becomes optional without its function members, and a class's `prototype` is dropped.
  - `DeepProjection` and `DeepImmutable` keep built-ins (`Date`, `Map`, `Set`, `RegExp`, `Error`, `Promise`,
    binary buffers) as they are, and project through optional fields and readonly arrays.

- [#1](https://github.com/asmleshiy/ts-foundation/pull/1) [`cf4e8fc`](https://github.com/asmleshiy/ts-foundation/commit/cf4e8fc8346633d9d408e6d5ef1e789f95dc3344) Thanks [@asmleshiy](https://github.com/asmleshiy)! - Rebuild the runtime helpers as the `@ts-foundation/core/utils` subpath, also re-exported from the root.
  
  - `isNil`, `sleep`, `fromJson` and `toJson` are kept.
  - Removed, the platform covering them: `deepCopy` (`structuredClone`), `isNilOrEmpty` (`!array?.length`), `inRange`,
    `isTrue` (text flags are read by `@ts-foundation/schema`), the `Json` namespace and `exact`.
  - `fromJson` returns `T | undefined` with `T = unknown` by default; it no longer claims an object.
  - `chunk(array, size)` splits an array into slices; `round(value, digits)` rounds half away from zero by the decimal
    exponent, so `round(1.005, 2)` is `1.01`.
  - Type predicates that never throw or convert: `isObject` (an object, not `null`), `isPlainObject` (prototype
    `Object.prototype` or `null`), `isFiniteNumber` (no `NaN` or `±Infinity`), `isValidDate` (no `Invalid Date`),
    `isStandardSchema` (an object or a function, as an ArkType type, carrying `~standard` with `validate`).
  - The projection functions move here from `@ts-foundation/projections` and are exported flat; the runtime
    `Projections` namespace is gone (`Projections` is the type namespace).
  - The projection functions return what the projection types describe:
    - `projection` projects array items and shares no array or object with its input;
    - `immutable` keeps arrays as frozen arrays instead of turning them into objects;
    - both keep built-ins such as `Date` and `Map` instead of turning them into `{}`;
    - `switchSchema` counts only own fields, so a field named like an inherited member (`toString`, `constructor`) is
      handled as data;
    - `flipSchema` freezes its result;
    - `projection` and `immutable` throw `TypeFailure` for data that contains itself, instead of overflowing the
      stack.
  - `merge`, `difference`, `intersection` and `groupBy` are removed (`{ ...a, ...b }`, `Object.groupBy`); `lens` is
    replaced by `pick(data, keys)`, with `omit(data, keys)` as its counterpart, typed `Pick` / `Omit`.
  - `Stopwatch`, a lap timer on `performance.now()`: `lap(label?)`, the getters `laps`, `lap_ms` and `total_ms`,
    `summary()` as data and `beautify()` as a table for a terminal; it logs nothing.

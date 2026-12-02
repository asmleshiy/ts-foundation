---
"@ts-foundation/core": minor
---

Rebuild the operators as the `@ts-foundation/core/operators` subpath, also re-exported from the root.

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
  failure into a `RejectIssue` with code `1.0`. Anything else becomes a `FailureInstance`, as in `TryCatch`,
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

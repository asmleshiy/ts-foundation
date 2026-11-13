---
"@ts-foundation/core": minor
---

Rebuild the operators as the `@ts-foundation/core/operators` subpath, also re-exported from the root.

- `Value`, `Resolve`, `Output` and `Http` keep their names and methods.
- Every conversion (`Resolve.fromError`, `Output.fromError`, `Http.fromError`) keeps the original error as
  `cause`, with its stack, and accepts any caught value (`unknown`): `null`, numbers and strings no longer
  crash it or end up as a non-string `message`.
- Issues and cancels are recognized across copies of the package, such as its ESM and CJS builds loaded side
  by side.
- `Value`:
  - `trueOrThrowCanceled` returns `true` instead of `false`;
  - `firstOrThrowEmptyArray` and `lastOrThrowEmptyArray` throw `EmptyArrayFailure` for an empty array and
    `NilResultFailure` for a nil element (they used to throw `NilResultFailure` for an empty array, and `last…`
    `EmptyArrayFailure` for a nil element);
  - `orThrowNilResult`, `notNilOrThrowCanceled`, `firstOrThrowEmptyArray`, `lastOrThrowEmptyArray` and
    `Http.responseDataOrThrowNilResult` return the value without `null` / `undefined` in its type;
  - `orThrowEmptyArray` and `arrayNotEmptyOrThrowCanceled` return the array type they are given, `readonly`
    included; their type parameter is now the array type, not the element type (`<number[]>`, not
    `<number>`); `arrayNotEmptyOrThrowCanceled` accepts `null` / `undefined`.
- `Resolve.fromError` keeps every issue as is, failures included, and returns `Issue`; it used to turn a
  failure into a `RejectIssue` with code `1.0`.
- `Output`:
  - `Output.from` accepts a result of any type;
  - `failure` is the `Failure` class, so a stored failure is rethrown as the same object.
- `Http.fromError`:
  - maps 409, 429, 502, 503 and 504 to their `Http…Failure` classes;
  - maps an error without a response to `ConnectionFailure` instead of an `HttpFailure` without a status;
  - stores response data that is not an object as `args: { data }`, and leaves `args` undefined for no data.
- `HttpError.response` is optional.

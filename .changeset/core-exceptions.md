---
"@ts-foundation/core": minor
---

Rebuild the exceptions as the `@ts-foundation/core/exceptions` subpath, also re-exported from the root.

- Every issue and failure class keeps its name, code, HTTP status, parent class and default message.
- Renames:
  - `BaseIssue` → `Issue`, `FailureIssue` → `Failure`;
  - the shape types `Issue` → `TIssue`, `Failure` → `TFailure`;
  - `ISSUE_CODE` → `IssueCode`, `HTTP_STATUS` → `HttpStatus`, `ISSUE_SCOPE` → `IssueScope`: each is a frozen
    const and a type of the same name, the union of its values.
- The original error is kept: every constructor accepts `cause`, stored as the error's `cause` with its stack.
  It is not serialized, so `JSON.stringify` output is unchanged.
- `name` is a string literal per class, so it survives minification (it used to become the mangled class name).
- A constructor arg passed as `undefined` keeps the default instead of erasing it.
- `NeverError`'s `name` is `'NeverError'` instead of `'Error'`.
- New guards `isIssue(value)` and `isFailure(value)` recognize issues across copies of the package, such as
  its ESM and CJS builds loaded side by side, where `instanceof` fails.
- New codes and classes:
  - `Http409Conflict`, `Http429TooManyRequests`, `Http502BadGateway`, `Http503ServiceUnavailable`,
    `Http504GatewayTimeout`, each with an `Http…Failure` class;
  - `RuntimeIssue` (`RuntimeFailure`) and `TypeIssue` (`TypeFailure`, under `RuntimeFailure`).
- Custom codes: scopes 0–9 are reserved for the library. `defineIssueCodes` checks and freezes a custom code
  set, `isCodeOf` guards it, and `issueArgs` builds a custom class's constructor args.
- The abstract `Issue` and `Failure` constructors take the resolved fields; subclasses of `IssueInstance` and
  `FailureInstance` are unaffected.

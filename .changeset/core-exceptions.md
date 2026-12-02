---
"@ts-foundation/core": minor
---

Rebuild the exceptions as the `@ts-foundation/core/exceptions` subpath, also re-exported from the root.

- A smaller catalogue, each class answering with the status right for the caller:
  - `ValidationFailure` answers 400, `NotFoundFailure` 404, `ConnectionFailure` 503, `OperationAbortedIssue` 409;
    the other failures of a value keep 500;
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
- `ISSUE_METADATA` and the metadata bag are removed.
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
- New: `RuntimeFailure` (`2.7`) and `TypeFailure` (`2.7.1`, under `RuntimeFailure`).
- Custom codes: scopes 0–9 are reserved for the library. `defineIssueCodes` checks and freezes a custom code
  set, `isCodeOf` guards it, and `issueArgs(defaults, args)` builds a custom class's constructor args from its
  own code, status and message.
- The abstract `Issue` and `Failure` constructors take the resolved fields; subclasses of `IssueInstance` and
  `FailureInstance` are unaffected.

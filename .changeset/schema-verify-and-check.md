---
"@ts-foundation/schema": minor
---

Rules run after every field of a class passed, on the parsed, typed instance: `verify: (value, instance)` on a field,
its issue at the field, and the class decorator `Schema.Check({ check, path? })`, its issue at `path` or at the class.
A rule comparing fields (`date_to` after `date_from`) reads them converted, and is not run when a field already
failed. `verify` travels with its field into mapped classes; `Schema.Check` does not.

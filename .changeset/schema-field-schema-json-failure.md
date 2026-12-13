---
"@ts-foundation/schema": patch
---

`Field.Schema` throws `TypeFailure` naming `json_schema` when its library cannot write the schema's JSON Schema, such
as zod for `z.coerce.date()`, the library's error kept as `cause`, instead of the library's own error.

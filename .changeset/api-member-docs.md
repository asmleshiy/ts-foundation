---
"@ts-foundation/core": patch
"@ts-foundation/schema": patch
"@ts-foundation/config": patch
"@ts-foundation/openapi": patch
---

Every member of the public API objects (`Method`, `Fn`, `Class`, `Broadcast`, `Schema`, `Field`, `FieldAlias`,
`Config`, `OpenApi`) has a JSDoc of its own, so an editor shows what `Schema.parse` or `Field.OneOf` does on hover;
`Method`, `Fn` and `Class` members summarise their decorator and link to its full docs.

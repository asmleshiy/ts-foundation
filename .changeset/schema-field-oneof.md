---
"@ts-foundation/schema": minor
---

`Field.OneOf({ by, of })` holds one of several classes, picked by the value of the input key `by`: an instance of the
chosen class, its issues under the field's path, encoded by its own rules (secrets masked, hidden fields left out),
documented as `oneOf` its classes, with a `discriminator` in `Schema.openapi`. A missing or unknown `by` value is one
`invalid_union` issue at `<field>.<by>`. `Schema.describe` lists the classes as `variants`.

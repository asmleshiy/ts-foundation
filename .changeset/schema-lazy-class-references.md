---
"@ts-foundation/schema": minor
---

A field takes a class lazily: wherever a field takes a class as `of`, it also takes an arrow function returning one,
`@Field.Array({ of: () => Category })`, called on first use. A class can refer to itself under standard decorators,
and classes can refer to ones declared below them in either decorator form.

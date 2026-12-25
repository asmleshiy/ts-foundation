# @ts-foundation/schema

## 0.2.1

### Patch Changes

- Updated dependencies [[`427d6e8`](https://github.com/asmleshiy/ts-foundation/commit/427d6e843b4da5f98084307c130fd51f9c89bccf), [`9d398d4`](https://github.com/asmleshiy/ts-foundation/commit/9d398d48b17d9c6d7ae4ebf985cf3ae404a4b429), [`c61242a`](https://github.com/asmleshiy/ts-foundation/commit/c61242ae72182a60fb3402def4a827e710627f11), [`6ab92dd`](https://github.com/asmleshiy/ts-foundation/commit/6ab92dde79d22a666c51dc2e66acd681ddf38f59), [`3ba5415`](https://github.com/asmleshiy/ts-foundation/commit/3ba541554e6c989be67e1586c17afb09b0f979cf), [`1b7b662`](https://github.com/asmleshiy/ts-foundation/commit/1b7b662557e6efc2c5181507017eee345a4fd163)]:
  - @ts-foundation/core@0.3.0

## 0.2.0

### Minor Changes

- [#5](https://github.com/asmleshiy/ts-foundation/pull/5) [`d86834c`](https://github.com/asmleshiy/ts-foundation/commit/d86834cdab0008da82a351384646c63edb16b95c) Thanks [@asmleshiy](https://github.com/asmleshiy)! - `Field.OneOf({ by, of })` holds one of several classes, picked by the value of the input key `by`: an instance of the
  chosen class, its issues under the field's path, encoded by its own rules (secrets masked, hidden fields left out),
  documented as `oneOf` its classes, with a `discriminator` in `Schema.openapi`. A missing or unknown `by` value is one
  `invalid_union` issue at `<field>.<by>`. `Schema.describe` lists the classes as `variants`.

- [#5](https://github.com/asmleshiy/ts-foundation/pull/5) [`22603b3`](https://github.com/asmleshiy/ts-foundation/commit/22603b3133ac4a7e815d6b70ca60482a032d3fce) Thanks [@asmleshiy](https://github.com/asmleshiy)! - A field takes a class lazily: wherever a field takes a class as `of`, it also takes an arrow function returning one,
  `@Field.Array({ of: () => Category })`, called on first use. A class can refer to itself under standard decorators,
  and classes can refer to ones declared below them in either decorator form.

- [#5](https://github.com/asmleshiy/ts-foundation/pull/5) [`e597480`](https://github.com/asmleshiy/ts-foundation/commit/e59748063c341e3d4f61de1f588ec5b7593d60ae) Thanks [@asmleshiy](https://github.com/asmleshiy)! - Rules run after every field of a class passed, on the parsed, typed instance: `verify: (value, instance)` on a field,
  its issue at the field, and the class decorator `Schema.Check({ check, path? })`, its issue at `path` or at the class.
  A rule comparing fields (`date_to` after `date_from`) reads them converted, and is not run when a field already
  failed. `verify` travels with its field into mapped classes; `Schema.Check` does not.

### Patch Changes

- [#5](https://github.com/asmleshiy/ts-foundation/pull/5) [`28ec4a2`](https://github.com/asmleshiy/ts-foundation/commit/28ec4a2ecbe3401ea7bb9405166dcb5b21645d6c) Thanks [@asmleshiy](https://github.com/asmleshiy)! - Every member of the public API objects (`Method`, `Fn`, `Class`, `Broadcast`, `Schema`, `Field`, `FieldAlias`,
  `Config`, `OpenApi`) has a JSDoc of its own, so an editor shows what `Schema.parse` or `Field.OneOf` does on hover;
  `Method`, `Fn` and `Class` members summarise their decorator and link to its full docs.

- [#5](https://github.com/asmleshiy/ts-foundation/pull/5) [`ed9f3c4`](https://github.com/asmleshiy/ts-foundation/commit/ed9f3c4355bd3a6eed9223ed9751e605f25e1e4b) Thanks [@asmleshiy](https://github.com/asmleshiy)! - `Field.Schema` throws `TypeFailure` naming `json_schema` when its library cannot write the schema's JSON Schema, such
  as zod for `z.coerce.date()`, the library's error kept as `cause`, instead of the library's own error.
- Updated dependencies [[`28ec4a2`](https://github.com/asmleshiy/ts-foundation/commit/28ec4a2ecbe3401ea7bb9405166dcb5b21645d6c), [`8b85c21`](https://github.com/asmleshiy/ts-foundation/commit/8b85c2196df9f7532ad5f9c689d618924f01e258), [`153ef44`](https://github.com/asmleshiy/ts-foundation/commit/153ef4420e210b5a09d6730f21b2629bbfef891f)]:
  - @ts-foundation/core@0.2.0

## 0.1.0

### Minor Changes

- [#1](https://github.com/asmleshiy/ts-foundation/pull/1) [`a92c1d1`](https://github.com/asmleshiy/ts-foundation/commit/a92c1d109cb8847016528559c4f8cf131f1c22e3) Thanks [@asmleshiy](https://github.com/asmleshiy)! - First release: class fields that validate, convert and document themselves, for `@ts-foundation/core`, with no
  validation library to install. `Field.*` decorators, `Schema.parse` and `Schema.encode`, case aliases, classes mapped
  from classes, JSON Schema and OpenAPI docs stating what the checks accept, Standard Schema in both directions
  (`Field.Schema` takes a schema of any library, `Schema.standard` gives one) and cache serializers.

### Patch Changes

- Updated dependencies [[`a92c1d1`](https://github.com/asmleshiy/ts-foundation/commit/a92c1d109cb8847016528559c4f8cf131f1c22e3), [`b6039ea`](https://github.com/asmleshiy/ts-foundation/commit/b6039eade54898ce1550445c548db30c973eda2a), [`a92c1d1`](https://github.com/asmleshiy/ts-foundation/commit/a92c1d109cb8847016528559c4f8cf131f1c22e3), [`0a1ab4d`](https://github.com/asmleshiy/ts-foundation/commit/0a1ab4d633f92535fa05f71e9d883adf08fb866b), [`a92c1d1`](https://github.com/asmleshiy/ts-foundation/commit/a92c1d109cb8847016528559c4f8cf131f1c22e3), [`126359f`](https://github.com/asmleshiy/ts-foundation/commit/126359fd29871021cd192f8323ad6a69a878faef), [`cf4e8fc`](https://github.com/asmleshiy/ts-foundation/commit/cf4e8fc8346633d9d408e6d5ef1e789f95dc3344)]:
  - @ts-foundation/core@0.1.0

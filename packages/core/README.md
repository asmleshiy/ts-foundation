# @ts-foundation/core

TypeScript foundation library. Each feature is a subpath export and is also re-exported from the root.

| Subpath                     | Feature                       | Status |
|-----------------------------|-------------------------------|--------|
| `@ts-foundation/core/types` | Utility types and projections | ready  |

```sh
pnpm add @ts-foundation/core
```

## Types

Type-only: importing them adds no runtime code.

```ts
import { Combine, Override } from '@ts-foundation/core/types'
// or from the root: import { Combine, Override } from '@ts-foundation/core'
```

Every type has a JSDoc example; hover it in your editor for the details.

### Shaping objects

| Type                         | What it does                                               |
|------------------------------|------------------------------------------------------------|
| `Combine<T>`                 | flattens an intersection into one object type              |
| `Select<TSelect, TFrom>`     | `TFrom`'s fields whose keys are in `TSelect`, keys checked |
| `Subtract<TSubtract, TFrom>` | `TFrom` without the keys of `TSubtract`, keys checked      |
| `Override<TFields, TFrom>`   | replaces the types of fields that exist on `TFrom`         |
| `Extend<TFields, TFrom>`     | replaces existing fields and adds new ones                 |
| `Difference<T1, T2>`         | fields present in only one of the two                      |
| `Intersection<T1, T2>`       | shared fields, typed from `T2`                             |
| `Merge<T1, T2>`              | both, `T2` winning on shared fields                        |
| `PickRest<T, K>`             | `Omit` with checked keys                                   |
| `Mutable<T>`                 | strips `readonly`                                          |
| `Reflect<T>`                 | every field optional                                       |
| `Malformed<T>`               | every field optional and `unknown`                         |
| `DeepPartial<T>`             | recursive `Partial`                                        |
| `DeepReadonly<T>`            | recursive `Readonly`                                       |

### Keys, values and constraints

| Type                 | What it does                                               |
|----------------------|------------------------------------------------------------|
| `ObjectKeys<T>`      | non-function keys of `T`, as strings                       |
| `ObjectValues<T>`    | non-function value types of `T`                            |
| `ExcludeExact<T, K>` | keys of `T` except `K`, keys checked                       |
| `ExtractExact<T, K>` | the keys `K` of `T`, keys checked                          |
| `TypePicker<T, K>`   | members `K` of the union `T`, members checked              |
| `TypeOmit<T, K>`     | members of the union `T` except `K`, members checked       |
| `Checkbox<T, Keys>`  | at least one of `Keys` is required                         |
| `Toggle<T, Keys>`    | exactly one of `Keys` is set                               |
| `KeysSelector<T>`    | non-empty `{ [key]: true }` selection of `T`'s data keys   |
| `Blueprint<T>`       | `{ [key]: undefined }` over `T`'s data keys, for key lists |
| `Dictionary<K, V>`   | a record whose every key is optional                       |
| `Enum<T>`            | constraint for const-object enums                          |
| `IntRange<F, T>`     | integers from `F` up to, not including, `T`                |
| `Nil`                | `null \| undefined`                                        |

```ts
import { Enum, ObjectValues } from '@ts-foundation/core/types'

export const STATE = {
  Success: 'SUCCESS',
  Error: 'ERROR',
} as const

Object.freeze(STATE satisfies Enum<Uppercase<string>>)

export type State = ObjectValues<typeof STATE> // 'SUCCESS' | 'ERROR'
```

### Projections

A projection is the **data part** of a type: what remains once everything that is not a data field is cut
off. It describes the plain object a projection function returns.

| Type                           | What it does                                                    |
|--------------------------------|-----------------------------------------------------------------|
| `Projection<T>`                | the data fields of `T`                                          |
| `DeepProjection<T>`            | `Projection` at every level, through arrays and optional fields |
| `Immutable<T>`                 | `Projection` with every field `readonly`                        |
| `DeepImmutable<T>`             | `Immutable` at every level                                      |
| `Undefinable<T>`               | adds `\| undefined` to every field                              |
| `SwitchSchema<T, TSchema>`     | renames fields by a `{ from: to }` schema                       |
| `FlipSchema<T>`                | swaps the keys and values of a schema                           |
| `Lens<T>`                      | non-empty `{ [key]: undefined }` selection of `T`'s data keys   |
| `LensProjection<TData, TLens>` | the fields picked by a lens, each possibly `undefined`          |
| `GroupBy<T, K>`                | entries grouped by a string key                                 |

What a projection keeps:

| Field                                                    | In a projection                              |
|----------------------------------------------------------|----------------------------------------------|
| data fields                                              | kept; optional stays optional, no `readonly` |
| functions, methods, arrow properties, constructors       | dropped                                      |
| optional methods (`save?: () => void`)                   | dropped                                      |
| function or data (`(() => void) \| string`)              | optional, without the function (`?: string`) |
| symbol keys, a class's `prototype`                       | dropped                                      |
| built-ins in the deep variants (`Date`, `Map`, `Set`, …) | kept as they are                             |

```ts
import { Projection } from '@ts-foundation/core/types'

type User = { readonly id: number, name?: string, save: () => void }

type UserData = Projection<User> // { id: number, name?: string }
```

Two things a type cannot tell apart from data fields:

- **getters and setters** are kept by the type, but live on the prototype and are skipped at runtime;
- **TypeScript `private` / `protected` fields** are hidden by the type, but are ordinary properties at runtime,
  so a projection copies them. Use `#private` for fields that must never be projected.

`Select`, `Subtract`, `Override`, `Extend`, `Difference`, `Intersection` and `Merge` also exist as
projections, under the `Projections` namespace:

```ts
import { Projections } from '@ts-foundation/core/types'

type User = { id: number, name: string, save: () => void }

type Picked = Projections.Select<{ id: unknown, save: unknown }, User> // { id: number }
```

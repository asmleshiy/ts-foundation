---
"@ts-foundation/core": minor
---

Rebuild the utility types as the `@ts-foundation/core/types` subpath, also re-exported from the root.

- The core types keep their names, arguments and behavior. `PercentType` is removed; use `IntRange<0, 101>`.
- `Falsy` is new: `false | 0 | 0n | '' | null | undefined`, the falsy values with a literal type.
- The projection types move here from `@ts-foundation/projections`. The four that share a name with a core type
  are under the `Projections` namespace: `Projections.Select`, `Projections.Subtract`, `Projections.Override`,
  `Projections.Extend`. `Projections.Difference`, `Projections.Intersection`, `Projections.Merge`, `Lens`,
  `LensProjection` and `GroupBy` are removed with the functions they typed.
- Projection types keep data fields only: optional fields stay optional, optional methods are dropped, a
  function-or-data field becomes optional without its function members, and a class's `prototype` is dropped.
- `DeepProjection` and `DeepImmutable` keep built-ins (`Date`, `Map`, `Set`, `RegExp`, `Error`, `Promise`,
  binary buffers) as they are, and project through optional fields and readonly arrays.

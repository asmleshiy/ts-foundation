---
"@ts-foundation/core": minor
---

Rebuild the runtime helpers as the `@ts-foundation/core/utils` subpath, also re-exported from the root.

- `isNil`, `sleep`, `isTrue`, `inRange`, `isNilOrEmpty`, `fromJson`, `toJson`, `deepCopy` and the `Json` namespace
  are kept. `exact` is removed.
- `deepCopy` uses `structuredClone`: `Date`, `Map`, `Set`, `BigInt`, `NaN`, `undefined` fields and circular
  references now survive the copy; a value holding a function returns `undefined`.
- `fromJson` returns `T | undefined` with `T = unknown` by default; it no longer claims an object.
- `isNilOrEmpty` accepts `readonly T[] | null | undefined`.
- The projection functions move here from `@ts-foundation/projections` and are exported flat; the runtime
  `Projections` namespace is gone (`Projections` is the type namespace).
- The projection functions return what the projection types describe:
  - `projection` projects array items and shares no array or object with its input;
  - `immutable` keeps arrays as frozen arrays instead of turning them into objects;
  - both keep built-ins such as `Date` and `Map` instead of turning them into `{}`;
  - `difference`, `merge`, `switchSchema` and `lens` count only own fields, so a field named like an inherited
    member (`toString`, `constructor`) is handled as data;
  - `merge` drops a field whose winning value is a function;
  - `flipSchema` freezes its result;
  - `groupBy` no longer throws for group keys such as `toString` or `__proto__`.
- `lens` accepts a lens over a subset of fields when the data type is given explicitly.
- `Stopwatch`, a lap timer on `performance.now()`: `lap(label?)`, the getters `laps`, `lap_ms` and `total_ms`,
  `summary()` as data and `beautify()` as a table for a terminal; it logs nothing.

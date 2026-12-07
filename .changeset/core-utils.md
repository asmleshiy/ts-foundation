---
"@ts-foundation/core": minor
---

Rebuild the runtime helpers as the `@ts-foundation/core/utils` subpath, also re-exported from the root.

- `isNil`, `sleep`, `fromJson` and `toJson` are kept.
- Removed, the platform covering them: `deepCopy` (`structuredClone`), `isNilOrEmpty` (`!array?.length`), `inRange`,
  `isTrue` (text flags are read by `@ts-foundation/schema`), the `Json` namespace and `exact`.
- `fromJson` returns `T | undefined` with `T = unknown` by default; it no longer claims an object.
- `chunk(array, size)` splits an array into slices; `round(value, digits)` rounds half away from zero by the decimal
  exponent, so `round(1.005, 2)` is `1.01`.
- Type predicates that never throw or convert: `isObject` (an object, not `null`), `isPlainObject` (prototype
  `Object.prototype` or `null`), `isFiniteNumber` (no `NaN` or `±Infinity`), `isValidDate` (no `Invalid Date`),
  `isStandardSchema` (an object or a function, as an ArkType type, carrying `~standard` with `validate`).
- The projection functions move here from `@ts-foundation/projections` and are exported flat; the runtime
  `Projections` namespace is gone (`Projections` is the type namespace).
- The projection functions return what the projection types describe:
  - `projection` projects array items and shares no array or object with its input;
  - `immutable` keeps arrays as frozen arrays instead of turning them into objects;
  - both keep built-ins such as `Date` and `Map` instead of turning them into `{}`;
  - `switchSchema` counts only own fields, so a field named like an inherited member (`toString`, `constructor`) is
    handled as data;
  - `flipSchema` freezes its result;
  - `projection` and `immutable` throw `TypeFailure` for data that contains itself, instead of overflowing the
    stack.
- `merge`, `difference`, `intersection` and `groupBy` are removed (`{ ...a, ...b }`, `Object.groupBy`); `lens` is
  replaced by `pick(data, keys)`, with `omit(data, keys)` as its counterpart, typed `Pick` / `Omit`.
- `Stopwatch`, a lap timer on `performance.now()`: `lap(label?)`, the getters `laps`, `lap_ms` and `total_ms`,
  `summary()` as data and `beautify()` as a table for a terminal; it logs nothing.

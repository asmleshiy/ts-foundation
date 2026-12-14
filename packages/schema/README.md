# @ts-foundation/schema

Class fields that validate, convert and document themselves. One `Field.*` decorator per field declares its type,
its constraints and its docs; `Schema.parse` turns any input into a validated instance, `Schema.encode` turns it back
into plain JSON, and `Schema.json` / `Schema.openapi` describe it. It checks its fields itself, with no validation
library to install; a schema of any Standard Schema library (zod, ArkType, Valibot) plugs into a field.

```sh
pnpm add @ts-foundation/schema @ts-foundation/core
```

```ts
import { Field, Schema } from '@ts-foundation/schema'

class Search {

  @Field.String({
    case: 'lower',
    trim: true,
  })
  q: string

  @Field.Int({
    default: 20,
    max: 100,
    min: 1,
  })
  limit: number

  @Field.Date({ optional: true })
  from?: Date

}

const search = Schema.parse({
  of: Search,
  value: { limit: '50', q: ' Shoes ' }, // { q: 'shoes', limit: 50 }, an instance of Search
})
```

Both decorator forms work: legacy (`experimentalDecorators`) and standard. Under standard decorators the field's type
is checked against the decorator at compile time. Importing the package installs `Symbol.metadata` when the runtime
has none.

## Fields

| Field     | Value                         | Own options                                                 |
|-----------|-------------------------------|-------------------------------------------------------------|
| `String`  | `string`                      | `case`, `max`, `min`, `pattern`, `trim`                     |
| `Email`   | `string`, an email            | as `String`                                                 |
| `Uuid`    | `string`, a UUID              | as `String`                                                 |
| `Url`     | `string`, a URL               | as `String`, plus `protocols`                               |
| `Int`     | `number`, an integer          | `max`, `min`, `multiple_of`                                 |
| `Float`   | `number`                      | as `Int`, plus `round` (decimal places)                     |
| `Boolean` | `boolean`                     |                                                             |
| `Date`    | `Date`                        | `max`, `min`                                                |
| `Enum`    | one of `of`'s values          | `of`: an enum object or a list                              |
| `Object`  | an instance of the class `of` | `of`                                                        |
| `OneOf`   | an instance of one of `of`    | `by` (the input key choosing), `of` (its values to classes) |
| `Array`   | a list of `of`                | `of`, `max`, `min`, `unique`                                |
| `Record`  | an object of `of` values      | `of`, `key` (a field every key is checked by), `max`, `min` |
| `Json`    | `of`, parsed from JSON text   | `of`                                                        |
| `Schema`  | a Standard Schema's output    | `schema`, `json_schema`, `name`                             |
| `Allow`   | the value as given            |                                                             |

`Array`, `Record` and `Json` take a field or a class as `of`, so they compose:
`Field.Json({ of: Field.Record({ of: Price }) })`. `Schema` takes a schema of any Standard Schema library (zod,
valibot, arktype); one that validates asynchronously throws `TypeFailure`. Its docs come from the library (Standard
JSON Schema); a schema the library cannot document, such as zod's `z.coerce.date()`, throws `TypeFailure` when the
decorator is applied, unless `json_schema` documents it.

`Field.Schema` adds about 5 ns to the library's own check, but each one is a call of the library, which pays its
setup every time: eight zod schemas checked one by one take about 1.7× one `z.object` holding them. Use the schema
layer's own fields where they fit, and one `Field.Schema` of an object for a group of fields only another library
can check.

Where a field takes a class as `of`, it also takes an arrow function returning one, for a class that refers to itself
or to one declared below it:

```ts
class Category {

  @Field.String()
  name: string

  @Field.Array({ of: () => Category })
  children: Category[]

  @Field.Object({ of: () => Owner, optional: true })
  owner?: Owner

}

class Owner {

  @Field.Array({ of: () => Category })
  categories: Category[]

}
```

Under standard decorators, `of: Category` inside `Category` does not compile (TS2449, the class is read while it is
being defined), and in either form a class declared below is not there yet. The function is called on first use and
its class kept; it returning anything but a class throws `TypeFailure` then. Write an arrow function: a
`function () { … }` has a `prototype`, as a class does, and is read as one.

`OneOf` holds one of several classes, chosen by the value of one input key, `by` (a discriminated union):

```ts
class CardPayment {

  @Field.Enum({ of: ['card'] })
  kind: 'card'

  @Field.String({ secret: true })
  card_token: string

}

class BankPayment {

  @Field.Enum({ of: ['bank'] })
  kind: 'bank'

  @Field.String()
  iban: string

}

class Order {

  @Field.OneOf({ by: 'kind', of: { bank: BankPayment, card: CardPayment } })
  payment: BankPayment | CardPayment

}
```

The value is parsed as the class its `by` value names: an instance of it, its issues under the field's path
(`payment.iban`), `strict` passed on. A value that is not an object is one issue at the field; a missing or unknown
`by` value one issue at `payment.kind`, code `invalid_union`, listing the values taken. Every class declares a field
read under `by`, else the first use throws `TypeFailure`; typing it as a literal (`kind: 'card'`) lets
`payment.kind === 'card'` narrow the union. `encode` writes the value by the class it was parsed as, or the one its
`by` value names; an object matching neither throws `TypeFailure`. The docs give `oneOf` the classes, and
`Schema.openapi` a `discriminator` mapping each value to its component. A class in `of` may be an arrow function
returning one, and `OneOf` composes like any field: `Field.Array({ of: Field.OneOf({ … }) })`. A union without such
a key (`string | number`) is a job for `Field.Schema`.

- `Email` takes dotted local parts of letters, digits and `_ ' + -`, and a domain ending in a top-level domain of two
  letters or more: no quoted names, IP literals or non-ASCII letters.
- `Uuid` takes versions 1 to 8 with the RFC 9562 variant, and the nil and max UUIDs, in any letter case.
- `Url` takes what `URL.canParse` reads, trimmed, with a protocol in `protocols`, `['http:', 'https:']` unless given:
  `javascript:` and `data:` URLs are refused unless listed.
- `pattern` takes no `i`, `m` or `s` flag, which JSON Schema cannot write; such a pattern throws `TypeFailure`, so the
  docs never state another rule than the check.

A class's fields are its parents' followed by its own. A subclass declaring a parent's field again replaces it in
place (`declare` under legacy decorators; `Schema.Omit` under standard ones). Two `Field.*` decorators on one field
throw `TypeFailure`.

### Options every field takes

| Option        | What it does                                                                          |
|---------------|---------------------------------------------------------------------------------------|
| `optional`    | A missing key leaves the field out instead of failing                                 |
| `nullable`    | Accepts `null` besides the field's type                                               |
| `default`     | Stands for a missing key, a function called each time; the field is then not required |
| `when`        | Reads the field only when it returns `true`; otherwise it is skipped and left out     |
| `before`      | Runs on the value as given, before it is checked                                      |
| `check`       | An extra rule on the validated value: `false` or a message fails the field            |
| `after`       | Runs on the validated value; its result is the field's value                          |
| `verify`      | A rule on the value and the parsed instance, run once every field of the class passed |
| `fallback`    | Replaces an invalid value instead of failing, a function called each time             |
| `alias`       | The input key to read, write and name issues by, or a `FieldAlias` rule               |
| `message`     | Replaces the message of every issue the field finds                                   |
| `coerce`      | `false` keeps a string from being converted into the field's type                     |
| `secret`      | Documented `writeOnly`; written as `SECRET_MASK` by `encode` with `mask_secrets`      |
| `hidden`      | Left out of the docs, and of `encode` with `omit_hidden`; still parsed                |
| `description` | Documents the field                                                                   |
| `example`     | Documents an example; left out for a `secret` field                                   |
| `deprecated`  | Documents the field as deprecated; still read and written                             |

A field runs `when`, then the missing case (`default`, `optional`), `before`, the conversion, its type and
constraints, `check` and `after`. A failure takes `fallback`, or becomes an issue. Once every field of the class
passed, its fields' `verify` run, then its `Schema.Check` rules.

### Conversion

Only strings are converted, into the field's own type: `Int` and `Float` from numbers in text, `Boolean` from
`'true'`, `'false'`, `'1'` and `'0'`, `Date` from ISO 8601 strings (a time without a zone being UTC) and timestamps,
`Enum` a number from text, `Json` from JSON text. Query strings, forms and environment variables parse as they are.
`coerce: false` turns it off for a field.

### `when` and `check`

Both read the input by property name, whatever the aliases, with the values as given (not checked yet). The input is
typed by the class, so a key the class does not have fails to compile:

```ts
class Session {

  @Field.String({
    alias: 'user_role',
    optional: true,
  })
  role?: string

  @Field.Date({
    alias: 'other_date',
    optional: true,
    when: q => q.role !== undefined, // q.user_role does not compile
  })
  last_used_at?: Date

}
```

A key the class does not declare is not in the input; declare it (`Field.Allow({ optional: true })`) to read it.
`when` skips a field without an issue; `check` fails it, with its message when it returns a string, and a `check`
that throws becomes an issue with the thrown message.

### `verify` and `Schema.Check`

A rule comparing fields reads them parsed and typed with `verify`: it runs once every field of the class passed, on
the field's value and the parsed instance, typed as the class. `check` reads the input as given (`date_from` a string
or a timestamp); `verify` reads `date_from` as the `Date` it became.

```ts
class Period {

  @Field.Date()
  date_from: Date

  @Field.Date({ verify: (date_to, { date_from }) => date_to > date_from || 'date_to must be after date_from' })
  date_to: Date

}
```

A rule that belongs to no field is a class decorator, `Schema.Check`, its issue at `path` (an input key) or at the
class itself:

```ts
@Schema.Check({ check: ({ email, phone }) => Boolean(email ?? phone) || 'An email or a phone is required' })
class Contact {

  @Field.Email({ optional: true })
  email?: string

  @Field.String({ optional: true })
  phone?: string

}
```

- Neither runs when a field of the class failed: an invalid `date_from` is one issue, not two. A nested class's
  failing rule fails its field, so the holder's rules do not run either.
- `verify` is not run for a field left out or `null`; it fails the field at its own path, code `custom`, `message`
  applied. A rule that throws becomes an issue with the thrown message.
- Order: the fields' `verify` in declaration order, then the class's `Schema.Check` in the order written; a subclass
  runs its parents' rules first.
- `verify` travels with its field into `Omit`, `Pick`, `Partial`, `Merge` and `Aliased`. Under `Partial` a field it
  reads may be missing, which its type does not show: check it is there when the class may be made `Partial`.
  `Schema.Check` is not copied into a mapped class, which may lack the fields it reads.
- A field given as another's `of` takes no `verify` (`TypeFailure`): it has no class to read.
- The docs do not state these rules, as JSON Schema cannot; say them in a `description`.

## Parsing

| Function                                           | Returns                                                                |
|----------------------------------------------------|------------------------------------------------------------------------|
| `Schema.parse({ of, value, strict?, exception? })` | an instance of `of`, or throws `ValidationFailure` listing every issue |
| `Schema.safeParse({ of, value, strict? })`         | `{ success: true, value }` or `{ success: false, issues }`             |

- The instance is made from the class's prototype; its constructor does not run.
- Keys the class does not declare are left out; `strict: true` reports them (`unrecognized_keys`), nested classes
  included.
- `of` may also be a Standard Schema, validated synchronously.
- `exception` is the failure class `Schema.parse` throws instead of `ValidationFailure`, built from the same args as
  `Method.Args` gives its `exception`: the issues in `args.issues`, `message`, `method` and `sender`.

```ts
class UserInputFailure extends ValidationFailure {}

const user = Schema.parse({
  exception: UserInputFailure,
  of: User,
  value: body,
})
```

Every issue has a `code` (`required`, `invalid_type`, `too_small`, `too_big`, `invalid_format`, `not_multiple_of`,
`invalid_value`, `not_unique`, `unrecognized_keys`, `custom`), a `message` and a `path` naming the field as its sender
wrote it, by input key: `other_date`, `address.city`, `ids[2]`.

```ts
import { ValidationFailure } from '@ts-foundation/core/exceptions'

try {
  Schema.parse({
    of: Search,
    value: { limit: 'many' },
  })
}
catch (e) {
  if (e instanceof ValidationFailure) console.log(e.args.issues) // q: required, limit: invalid_type
}
```

## Encoding

`Schema.encode({ value, of?, mask_secrets?, omit_hidden? })` turns an instance into plain JSON, ready to send or
store: a `Date` into an ISO string, a `Json` field into text, nested classes, arrays and records into plain objects,
each field under its `alias`. A field holding `undefined` is left out, as is anything the class does not declare. The
class is the instance's own, or `of`.

| Option         | Effect                                                |
|----------------|-------------------------------------------------------|
| `mask_secrets` | writes a `secret` field as `SECRET_MASK` (`********`) |
| `omit_hidden`  | leaves a `hidden` field out                           |

Both apply at any depth, for an answer shown to a client.

## Aliases

`alias` is a string, or a `FieldAlias` rule deriving the key from the property name: `CamelCase`, `KebabCase`,
`SnakeCase`, `UpperSnakeCase`. The alias is the key `parse` reads, `encode` writes, the docs list and issues name.

`Schema.Aliased({ of, alias })` makes a class whose every field takes the rule, its own alias included; a nested class
keeps its own aliases. `encode` of such a class is typed with the keys the rule computes.

```ts
import { FieldAlias } from '@ts-foundation/schema'

class Account {

  @Field.Uuid()
  account_id: string

  @Field.String({ optional: true })
  display_name?: string

}

const AccountJson = Schema.Aliased({
  alias: FieldAlias.CamelCase,
  of: Account,
})

const account = Schema.parse({
  of: AccountJson,
  value: { accountId: '7c9e6679-7425-40de-944b-e07fc1f90ae7' }, // { account_id: '7c9e…' }
})
```

## Classes from classes

| Function                        | Class made                                               |
|---------------------------------|----------------------------------------------------------|
| `Schema.Omit({ of, keys })`     | the fields of `of` without `keys`                        |
| `Schema.Pick({ of, keys })`     | only `keys`                                              |
| `Schema.Partial({ of })`        | every field optional                                     |
| `Schema.Merge({ of: [A, B] })`  | the fields of all, a later class winning on a shared one |
| `Schema.Aliased({ of, alias })` | every field under the `FieldAlias` rule                  |

They copy field definitions, not methods nor `Schema.Check` rules, and can be parsed with, extended or nested. A key
that is no field throws `TypeFailure`.

```ts
class UserPatch extends Schema.Partial({ of: User }) {}
```

## Docs

| Function                      | Returns                                                                          |
|-------------------------------|----------------------------------------------------------------------------------|
| `Schema.json({ of })`         | the JSON Schema (draft 2020-12) of a class's input, nested classes in `$defs`    |
| `Schema.openapi({ schemas })` | the OpenAPI `components.schemas` of several classes and those they nest          |
| `Schema.describe({ of })`     | the fields of a class in order: key, decorator, options, JSON Schema, serializer |

Fields are listed by input key with their constraints, `description`, `example`, `default` and `deprecated`; a
`hidden` one is left out, and one without `optional`, `default`, `fallback` or `when` is required. A `Schema` field is
documented with `json_schema`, or what its library gives as Standard JSON Schema. A class's name keeps letters,
digits, `_`, `.` and `-`; a class without a name, or two classes of one name, throw `TypeFailure`.
`@ts-foundation/openapi` builds a whole document from these.

The docs state what the checks accept: `Email` and `Uuid` add their patterns beside `format: email` and `format: uuid`,
`Url` a pattern of its protocols beside `format: uri`. zod and ArkType give a `Schema` field's JSON Schema themselves;
for a library that gives none, such as Valibot, `json_schema` documents it, copied as given without its `$schema`, the
document declaring draft 2020-12 once:

```ts
import { toJsonSchema } from '@valibot/to-json-schema'
import * as v from 'valibot'

const Address = v.object({
  city: v.string(),
  zip: v.pipe(v.string(), v.length(5)),
})

class Order {

  @Field.Schema({
    json_schema: toJsonSchema(Address),
    schema: Address,
  })
  address: v.InferOutput<typeof Address>

}
```

A schema that refers to itself, such as a recursive zod schema (`$ref: '#'`) or a `json_schema` with `$defs`, takes a
`name`; without one it throws `TypeFailure` when the decorator is applied. A named field's JSON Schema becomes a
definition, as a nested class does: under `$defs` in `Schema.json` and `components.schemas` in `Schema.openapi`, the
field referring to it by `$ref`. Its references to its own root point at the definition, and each of its `$defs`
becomes a definition of its own, `<name>.<key>`. `Schema.describe` writes it in place, a reference to itself as any
value. A name keeps the characters a class's name does; two different schemas of one name, a class's included, throw
`TypeFailure`.

```ts
const Category = z.object({
  name: z.string(),
  get children () {
    return z.array(Category)
  },
})

class Catalog {

  @Field.Schema({
    name: 'Category',
    schema: Category,
  })
  root: z.output<typeof Category>

}

Schema.json({ of: Catalog })
// properties.root: { $ref: '#/$defs/Category' }
// $defs.Category.properties.children.items: { $ref: '#/$defs/Category' }
```

## Standard Schema and serializers

| Function                    | Returns                                                                               |
|-----------------------------|---------------------------------------------------------------------------------------|
| `Schema.standard({ of })`   | a Standard Schema of a class or a field, for `Method.Args` and any library taking one |
| `Schema.serializer({ of })` | the `decode` and `encode` of a class or a field                                       |

`standard` validates as `parse` does, its issues keeping their `code`, and gives its JSON Schema as Standard JSON
Schema. `serializer` is spread into the `shared` of `Method.Instance` and `Method.HashTable`, so a cached result keeps
its type: `decode` checks a value as `parse` does and throws `ValidationFailure` on one of another shape, which the
cache counts as a miss.

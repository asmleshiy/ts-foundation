# @ts-foundation/config

Typed configuration read from the environment. A config is a class of `@ts-foundation/schema` fields, each naming
the variable it reads; `Config.check()` reports every missing or invalid variable of the process at once, at startup,
and the same classes list the variables for docs and a `.env` example.

```sh
pnpm add @ts-foundation/config @ts-foundation/schema @ts-foundation/core zod
```

```ts
import { Config } from '@ts-foundation/config'
import { Field, FieldAlias } from '@ts-foundation/schema'

class DbConfig {

  @Field.String({
    alias: 'DB_HOST',
    description: 'Database host',
    example: 'db.local',
  })
  host: string

  @Field.Int({
    alias: 'DB_PORT',
    default: 5432,
  })
  port: number

  @Field.String({
    alias: FieldAlias.UpperSnakeCase, // DB_PASSWORD
    secret: true,
  })
  db_password: string

}

export const db = Config.register({ of: DbConfig })

Config.check() // throws one ValidationFailure listing every bad variable of every config

db.get().port // 5432 unless DB_PORT is set
```

## Configs

A config is a class of `Field.*` fields; every option of `@ts-foundation/schema` applies, and strings are converted
into the field's type (`'5432'` into `5432`, `'true'` into `true`, JSON text for a `Field.Json`).

- **A value field names its variable with `alias`**, in upper snake case: `DB_HOST`, `S3_BUCKET`.
  `FieldAlias.UpperSnakeCase` derives it from the property (`db_password` reads `DB_PASSWORD`).
- **A `Field.Object` field is a group:** its class reads its own variables from the same environment, to any depth.
  A group takes no `alias`. An optional group is left out when none of its variables is set; once one is, its
  required ones are required.
- **Two configs may read one variable;** `Config.variables` marks it a conflict if they type or require it
  differently.

```ts
class SmtpConfig {

  @Field.String({ alias: 'SMTP_HOST' })
  host: string

  @Field.Int({
    alias: 'SMTP_PORT',
    default: 587,
  })
  port: number

}

class AppConfig {

  @Field.Int({ alias: 'PORT' })
  port: number

  @Field.Object({ of: DbConfig })
  db: DbConfig

  @Field.Object({
    of: SmtpConfig,
    optional: true,
  })
  smtp?: SmtpConfig

}
```

`Config.register` checks a class when it is called and throws `TypeFailure` for a value field without `alias`,
aliases not in upper snake case (all of a class's named at once), an `alias` read twice in one class, a group with an
`alias`, a class holding itself, or an `example` its field does not take.

## Reading and checking

| Function                                   | What it does                                                               |
|--------------------------------------------|----------------------------------------------------------------------------|
| `Config.register({ of, scope?, source? })` | registers a config and returns its handle, `{ get, of }`                   |
| `handle.get()`                             | reads the config on first call and returns it from then on                 |
| `Config.check({ scope? })`                 | reads every registered config, or those of a scope, and throws one failure |
| `Config.reset({ scope? })`                 | forgets what was read, so the next `get` or `check` reads again            |

- Variables are read from `source`, else from `process.env` as it is at the first read. Load `.env` files before it,
  with `process.loadEnvFile()` or a loader of your choice.
- Missing or invalid variables throw one `ValidationFailure` (`@ts-foundation/core/exceptions`). Each issue in
  `args.issues` has the variable as its `path` (`DB_HOST`, `SETTINGS.theme` inside a JSON variable), and the message
  lists them: `Invalid configuration: PORT: Required; DB_HOST: Required; …`.
- Every registration goes to one registry for the process, shared by every copy of the package. Call
  `Config.check()` once at startup so a process reports all its bad variables in one deploy.
- `scope` (a `TsFoundation` scope) limits `check`, `reset` and the docs to the configs registered with it.

## Variables and docs

| Function                                | Returns                                                                         |
|-----------------------------------------|---------------------------------------------------------------------------------|
| `Config.variables({ scope? })`          | every variable once, sorted, with its type, required, default, readers, …       |
| `Config.markdown({ scope?, example? })` | those variables as a markdown table, conflicts explained, then a `.env` example |
| `Config.example({ scope? })`            | a `.env` text of every variable                                                 |

- A variable is required when one reader requires it, or required `with` the variables of its optional group.
- A `secret` field's variable is listed without its default, and its value is never shown: the example gives the
  field's `example`, else `<secret>`. `Schema.json` and `Schema.openapi` mark the field `writeOnly`.
- In `Config.example`, a value is the field's `example`, else its default, else one made from its type and
  constraints. A variable with a default or an optional one is commented out, an optional group under a line naming
  it. A value with spaces, `#`, quotes or `\` is quoted so dotenv reads it back as it is.

For `AppConfig` above:

```sh
DB_HOST=db.local
DB_PASSWORD=<secret>
# DB_PORT=5432
PORT=0

# AppConfig.smtp (optional): set all of these, or none
# SMTP_HOST=example
# SMTP_PORT=587
```

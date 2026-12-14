import { TypeFailure, ValidationFailure } from '@ts-foundation/core/exceptions'
import { TsFoundationScope } from '@ts-foundation/core/lifecycle'
import { Schema, SchemaIssue } from '@ts-foundation/schema'

import {
  exampleOfAll,
  markdownOf,
  Reading,
  variablesOf,
} from './docs'
import {
  assemble,
  ConfigNode,
  Leaf,
  leavesOf,
  treeOf,
  variableOf,
} from './tree'
import {
  ConfigHandle,
  ConfigSource,
  ConfigVariable,
  MarkdownArgs,
  RegisterArgs,
  ScopeArgs,
} from './types'

const REGISTRY: unique symbol = Symbol.for('@ts-foundation/config/registry')

type Loaded =
  | { issues: SchemaIssue[] }
  | { value: unknown }

type Registration = {
  loaded?: { value: unknown }
  leaves: Leaf[]
  nodes: ConfigNode[]
  of: RegisterArgs<unknown>['of']
  scope: TsFoundationScope | undefined
  source: ConfigSource | undefined
}

type Holder = {
  [REGISTRY]?: Set<Registration>
}

type ConfigApi = {

  /**
   * @description Reads every registered config, or those of a `scope`, and throws one `ValidationFailure` for all their
   * issues, so a process reports every bad variable at startup.
   */
  check: (args?: ScopeArgs) => void

  /**
   * @description A `.env` text of the variables: each value the field's `example`, else its default, else one made from
   * its type; a secret as its `example`, else `<secret>`; optional variables and optional groups commented out.
   */
  example: (args?: ScopeArgs) => string

  /**
   * @description The variables as a Markdown table for an application's variables document, the conflicts explained
   * below it, then an Example section of `example` unless `example: false`.
   */
  markdown: (args?: MarkdownArgs) => string

  /**
   * @description Registers a config class, checked at once: a value field without `alias`, aliases not in upper snake
   * case like `DB_HOST` (all of the class's named at once), an `alias` read twice in one class, a group with an
   * `alias`, a class holding itself or an `example` the field does not take throw `TypeFailure`. The handle's `get`
   * reads the config on first use, from `source` or `process.env` as it is then, and keeps it; missing or invalid
   * variables throw one `ValidationFailure`, each issue's `path` being its variable.
   *
   * @example
   *
   * ```ts
   * export const db = Config.register({ of: DbConfig })
   *
   * db.get().port
   * ```
   */
  register: <T> (args: RegisterArgs<T>) => ConfigHandle<T>

  /** @description Forgets what the registered configs, or those of a `scope`, read. */
  reset: (args?: ScopeArgs) => void

  /**
   * @description Every variable the registered configs read, or those of a `scope`, each once, sorted: its type,
   * whether it is required (`with` the variables of its optional group), default, description, secret flag and
   * readers, a variable its readers type or require differently being a `conflict`.
   */
  variables: (args?: ScopeArgs) => ConfigVariable[]
}

/**
 * @description Every registration of the process, shared by every copy of the package.
 */
export const registrations = (): Set<Registration> => {
  const holder = globalThis as Holder

  holder[REGISTRY] ??= new Set()

  return holder[REGISTRY]
}

const isDue = (registration: Registration, scope: TsFoundationScope | undefined): boolean =>
  scope === undefined || registration.scope === scope

const checkScope = (scope: unknown): void => {
  if (scope !== undefined && !(scope instanceof TsFoundationScope)) {
    throw new TypeFailure({ message: 'Config takes a scope made by TsFoundation.newScope' })
  }
}

const variables = (args?: ScopeArgs): ConfigVariable[] => {
  const { scope } = args || {}

  checkScope(scope)

  return variablesOf([...registrations()]
    .filter(registration => isDue(registration, scope))
    .flatMap(({ leaves, of, scope: owner }) => leaves.map((leaf): Reading => ({
      config: of.name,
      leaf,
      scope: owner?.name,
    }))))
}

const failureOf = (issues: SchemaIssue[], method: string): ValidationFailure => new ValidationFailure({
  args: { issues },
  message: `Invalid configuration: ${ issues.map(({ message, path }) => `${ path }: ${ message }`).join('; ') }`,
  method,
  sender: 'Config',
})

const load = (registration: Registration): Loaded => {
  const { leaves, nodes, of, source } = registration
  const result = Schema.safeParse({
    of,
    value: assemble(nodes, source ?? process.env).value,
  })

  if (!result.success) {
    return {
      issues: result.issues.map(found => ({
        ...found,
        path: variableOf(leaves, found.path),
      })),
    }
  }

  registration.loaded = { value: result.value }

  return registration.loaded
}

/**
 * @description Typed configuration read from the environment. A config is a class of `Field` decorators, each value
 * field naming the variable it reads with `alias` (`FieldAlias.UpperSnakeCase` names it from the property: `db_host`
 * reads `DB_HOST`); a `Field.Object` field is a group whose class reads its own variables from the same environment, an
 * optional group being left out when none of them is set.
 *
 * `register` a class, then `get` it from its handle; `check` reads every config at startup, `variables`, `markdown` and
 * `example` document them. Hover a member for what it does.
 *
 * @example
 *
 * ```ts
 * class DbConfig {
 *
 *   @Field.String({ alias: 'DB_HOST' })
 *   host: string
 *
 *   @Field.Int({
 *     alias: 'DB_PORT',
 *     default: 5432,
 *   })
 *   port: number
 *
 * }
 *
 * export const db = Config.register({ of: DbConfig })
 *
 * Config.check()
 * db.get().port
 * ```
 */
export const Config: Readonly<ConfigApi> = Object.freeze({
  check: (args?: ScopeArgs): void => {
    const { scope } = args || {}

    checkScope(scope)

    const issues = [...registrations()]
      .filter(registration => isDue(registration, scope))
      .flatMap(registration => {
        const loaded = registration.loaded ?? load(registration)

        return 'issues' in loaded ? loaded.issues : []
      })

    if (issues.length) throw failureOf(issues, 'check')
  },
  register: <T> ({ of, scope, source }: RegisterArgs<T>): ConfigHandle<T> => {
    checkScope(scope)

    if (source !== undefined && (typeof source !== 'object' || source === null)) {
      throw new TypeFailure({ message: 'Config.register takes an object of variables as source' })
    }

    const nodes = treeOf(of)
    const registration: Registration = {
      leaves: leavesOf(nodes),
      nodes,
      of,
      scope,
      source,
    }

    registrations().add(registration)

    return Object.freeze({
      get: (): T => {
        const loaded = registration.loaded ?? load(registration)

        if ('issues' in loaded) throw failureOf(loaded.issues, 'get')

        return loaded.value as T
      },
      of,
    })
  },
  example: (args?: ScopeArgs): string => exampleOfAll(variables(args)),
  markdown: (args?: MarkdownArgs): string => markdownOf(variables(args), args?.example ?? true),
  reset: (args?: ScopeArgs): void => {
    const { scope } = args || {}

    checkScope(scope)

    registrations().forEach(registration => {
      if (isDue(registration, scope)) delete registration.loaded
    })
  },
  variables,
})

import { Type } from '@nestjs/common'
import { Config } from '@ts-foundation/config'
import { TypeFailure } from '@ts-foundation/core/exceptions'

type ConfAliasesArgs = {
  of: Type
}

const ALIAS = /^[A-Z][A-Z0-9]*(_[A-Z0-9]+)*$/

/**
 * @description Throws `TypeFailure` at registration when the class reads a variable not named in upper snake case: a
 * misnamed variable is a coding error, so it fails in every environment, not only where the variable is unset.
 */
export const checkConfAliases = ({ of }: ConfAliasesArgs): void => {
  const invalid = Config
    .variables()
    .filter(({ readers }) => readers.some(({ config }) => config === of.name))
    .map(({ key }) => key)
    .filter(key => !ALIAS.test(key))

  if (invalid.length === 0) return

  const message = `${ of.name } must name its variables in UPPER_SNAKE_CASE: ${ invalid.join(', ') }`

  throw new TypeFailure({ message })
}

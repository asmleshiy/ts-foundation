import type { ArgumentMetadata, PipeTransform, Type } from '@nestjs/common'
import { Injectable } from '@nestjs/common'
import type { ValidationArgs, ValidationIssue } from '@ts-foundation/core/exceptions'
import { Http400ValidationFailure } from '@ts-foundation/core/exceptions'
import type { Combine } from '@ts-foundation/core/types'
import { Schema } from '@ts-foundation/schema'

type IssueArgs = Combine<
  & Pick<
    ArgumentMetadata,
    | 'data'
    | 'type'
  >
  & {
    issue: ValidationIssue
  }
>

const VALIDATED_TYPES: ReadonlySet<ArgumentMetadata['type']> = new Set(['body', 'param', 'query'])

const issueOf = ({ data, issue, type }: IssueArgs): ValidationIssue => {
  const { path } = issue
  const root = [type, data]
    .filter(part => Boolean(part))
    .join('.')

  return {
    ...issue,
    path: path ? `${ root }.${ path }` : root,
  }
}

/**
 * @description Checks a route's `@Body()`, `@Query()` and `@Param()` against their class when it is a `Field` class and
 * hands the route the parsed instance: strings coerced, undeclared keys dropped. Invalid input throws
 * `Http400ValidationFailure` with every problem in `args.issues`, each `path` led by where the value came from
 * (`body.name`). Any other argument, a custom decorator's included, passes as is.
 */
@Injectable()
export class SchemaPipe implements PipeTransform {

  private readonly schemas = new WeakMap<Type, boolean>()

  transform (value: unknown, { data, metatype, type }: ArgumentMetadata): unknown {
    if (!metatype || !VALIDATED_TYPES.has(type) || !this.isSchema(metatype)) return value

    const result = Schema.safeParse({
      of: metatype,
      value,
    })

    if (result.success) return result.value

    throw new Http400ValidationFailure<ValidationArgs>({
      args: { issues: result.issues.map(issue => issueOf({ data, issue, type })) },
      message: `${ metatype.name } is invalid`,
      method: 'transform',
      sender: SchemaPipe.name,
    })
  }

  private isSchema (metatype: Type): boolean {
    const known = this.schemas.get(metatype)

    if (known !== undefined) return known

    const is_schema = Schema
      .describe({ of: metatype })
      .length > 0

    this.schemas.set(metatype, is_schema)

    return is_schema
  }

}

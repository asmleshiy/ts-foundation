import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

import ts from 'typescript'
import { describe, expect, it } from 'vitest'

const ROOT = fileURLToPath(new URL('../../../../..', import.meta.url))

/**
 * @description A public API object: a `const` a package's entry exports, typed by a type of its own file (`Readonly<T>`
 * or `T`) and made by `Object.freeze`, such as `Schema`, `Field` or `Method`.
 */
type ApiObject = {
  file: string
  name: string
  type: ts.TypeLiteralNode
  type_name: string
}

const parse = (file: string): ts.SourceFile => ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true)

const resolve = (from: string, specifier: string): string | undefined => [`${ specifier }.ts`, `${ specifier }/index.ts`]
  .map(candidate => join(dirname(from), candidate))
  .find(candidate => existsSync(candidate))

/**
 * @description The names each file exports to the package's users, followed from `entry` through its relative
 * `export * from` and `export { … } from` statements; `undefined` as a file's names for all of them.
 */
const publicNamesOf = (entry: string, names: Map<string, Set<string> | undefined> = new Map()): Map<string, Set<string> | undefined> => {
  parse(entry).statements.forEach(statement => {
    if (!ts.isExportDeclaration(statement) || !statement.moduleSpecifier || !ts.isStringLiteral(statement.moduleSpecifier)) return

    const target = statement.moduleSpecifier.text.startsWith('.') ? resolve(entry, statement.moduleSpecifier.text) : undefined

    if (!target) return

    const { exportClause } = statement

    if (!exportClause) {
      const known = names.has(target)

      names.set(target, undefined)
      if (!known) publicNamesOf(target, names)

      return
    }

    if (!ts.isNamedExports(exportClause) || statement.isTypeOnly) return
    if (names.has(target) && names.get(target) === undefined) return

    const own = names.get(target) ?? new Set<string>()

    exportClause.elements.forEach(({ isTypeOnly, propertyName, name }) => {
      if (!isTypeOnly) own.add((propertyName ?? name).text)
    })
    names.set(target, own)
  })

  return names
}

const typeNameOf = (annotation: ts.TypeNode | undefined): string | undefined => {
  if (!annotation || !ts.isTypeReferenceNode(annotation)) return undefined

  const name = annotation.typeName.getText()
  const [inner] = annotation.typeArguments ?? []

  if (name === 'Readonly' && inner) return typeNameOf(inner)

  return annotation.typeArguments ? undefined : name
}

const isFrozen = (initializer: ts.Expression | undefined): boolean => initializer !== undefined
  && ts.isCallExpression(initializer)
  && initializer.expression.getText() === 'Object.freeze'

const apiObjectsOf = (file: string, exported: Set<string> | undefined): ApiObject[] => {
  const source = parse(file)
  const types = new Map<string, ts.TypeLiteralNode>()

  source.statements.forEach(statement => {
    if (ts.isTypeAliasDeclaration(statement) && ts.isTypeLiteralNode(statement.type)) types.set(statement.name.text, statement.type)
  })

  return source.statements.flatMap(statement => {
    const isExported = ts.isVariableStatement(statement)
      && statement.modifiers?.some(({ kind }) => kind === ts.SyntaxKind.ExportKeyword)

    if (!isExported) return []

    return statement.declarationList.declarations.flatMap(declaration => {
      const type_name = typeNameOf(declaration.type)
      const type = type_name === undefined ? undefined : types.get(type_name)

      if (!type || !type_name || !isFrozen(declaration.initializer) || !ts.isIdentifier(declaration.name)) return []
      if (exported && !exported.has(declaration.name.text)) return []

      return [{
        file: relative(ROOT, file),
        name: declaration.name.text,
        type,
        type_name,
      }]
    })
  })
}

const hasJsDoc = (member: ts.TypeElement): boolean => ts.getJSDocCommentsAndTags(member).length > 0

const apiObjects = readdirSync(join(ROOT, 'packages'))
  .map(name => join(ROOT, 'packages', name, 'src', 'index.ts'))
  .filter(entry => existsSync(entry))
  .flatMap(entry => [...publicNamesOf(entry)].flatMap(([file, exported]) => apiObjectsOf(file, exported)))

describe('the public API objects', () => {

  it('should be found in the packages, the known ones among them', () => {
    // When:
    const names = apiObjects.map(({ name }) => name)

    // Then:
    expect(names).toEqual(expect.arrayContaining(['Class', 'Config', 'Field', 'FieldAlias', 'Fn', 'Method', 'OpenApi', 'Schema']))
  })

  it.each(apiObjects.map(api => [`${ api.name } (${ api.file })`, api] as const))('should give every member of %s a JSDoc', (_, { type, type_name }) => {
    // When:
    const undocumented = type.members
      .filter(member => !hasJsDoc(member))
      .map(member => `${ type_name }.${ member.name?.getText() ?? '?' }`)

    // Then:
    expect(undocumented).toEqual([])
  })

})

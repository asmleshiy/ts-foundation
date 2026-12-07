import jsLint from '@eslint/js'
import stylisticPlugin from '@stylistic/eslint-plugin'
import type { Linter } from 'eslint'
import { defineConfig } from 'eslint/config'
import { importX } from 'eslint-plugin-import-x'
import globals from 'globals'
import typescriptLint from 'typescript-eslint'

const lintTS = '@typescript-eslint'
const stylistic = '@stylistic'

/**
 * @link https://eslint.style/rules
 * @link https://typescript-eslint.io/rules/
 */
const config: Linter.Config[] = defineConfig(
  jsLint.configs.recommended,
  {
    plugins: {
      [lintTS]: typescriptLint.plugin,
      [stylistic]: stylisticPlugin,
      'import-x': importX,
    },
    languageOptions: {
      parser: typescriptLint.parser,
      globals: {
        ...globals.node,
        BufferEncoding: 'readonly',
      },
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    ignores: [
      '**/node_modules/',
      '**/dist/',
      '**/coverage/',
      '**/.tmp/',
      'gitignore/*',
      '**/.gitignore/*',
    ],
  },
  {
    files: ['**/*.ts', '**/*.js'],
    rules: {
      'constructor-super': 'error',
      'for-direction': 'error',
      'getter-return': 'error',
      'no-async-promise-executor': 'error',
      'no-case-declarations': 'error',
      'no-class-assign': 'error',
      'no-compare-neg-zero': 'error',
      'no-cond-assign': 'error',
      'no-const-assign': 'error',
      'no-constant-binary-expression': 'warn',
      'no-constant-condition': 'error',
      'no-control-regex': 'error',
      'no-debugger': 'error',
      'no-delete-var': 'error',
      'no-dupe-args': 'error',
      'no-dupe-class-members': 'off',
      'no-dupe-else-if': 'error',
      'no-dupe-keys': 'error',
      'no-duplicate-case': 'error',
      'no-empty': 'off',
      'no-empty-character-class': 'error',
      'no-empty-pattern': 'error',
      'no-empty-static-block': 'error',
      'no-ex-assign': 'error',
      'no-extra-boolean-cast': 'off',
      'no-fallthrough': 'error',
      'no-func-assign': 'error',
      'no-global-assign': 'error',
      'no-import-assign': 'error',
      'no-invalid-regexp': 'error',
      'no-irregular-whitespace': 'error',
      'no-loss-of-precision': 'error',
      'no-misleading-character-class': 'error',
      'no-new-native-nonconstructor': 'error',
      'no-nonoctal-decimal-escape': 'error',
      'no-obj-calls': 'error',
      'no-octal': 'error',
      'no-prototype-builtins': 'error',
      'no-redeclare': 'off',
      'no-regex-spaces': 'error',
      'no-self-assign': 'error',
      'no-setter-return': 'error',
      'no-shadow-restricted-names': 'error',
      'no-sparse-arrays': 'error',
      'no-this-before-super': 'error',
      'no-undef': 'error',
      'no-unexpected-multiline': 'error',
      'no-unreachable': 'error',
      'no-unsafe-finally': 'error',
      'no-unsafe-negation': 'error',
      'no-unsafe-optional-chaining': 'error',
      'no-unused-labels': 'error',
      'no-unused-private-class-members': 'error',
      'no-unused-vars': [
        'off',
        {
          vars: 'local',
          args: 'none',
          caughtErrors: 'none',
          ignoreRestSiblings: true,
          ignoreClassWithStaticInitBlock: false,
        },
      ],
      'no-useless-backreference': 'error',
      'no-useless-catch': 'error',
      'no-useless-escape': 'error',
      'no-var': 'error',
      'no-with': 'error',
      'prefer-const': 'error',
      'prefer-rest-params': 'error',
      'prefer-spread': 'error',
      'require-yield': 'error',
      'use-isnan': 'error',
      'valid-typeof': 'error',
      'no-console': 'off',
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { regex: '\\.\\./libs/' },
            { regex: '\\.\\./core/' },
            { regex: '\\.\\./packages/' },
          ],
        },
      ],

      ['sort-imports']: [
        'error',
        {
          ignoreCase: true,
          ignoreDeclarationSort: true,
          ignoreMemberSort: false,
          allowSeparatedGroups: true,
          memberSyntaxSortOrder: ['none', 'all', 'multiple', 'single'],
        },
      ],

      'import-x/order': ['error', {
        groups: ['builtin', 'external', 'internal', 'parent', 'sibling', 'index'],
        pathGroups: [
          {
            pattern: '**',
            group: 'internal',
            position: 'after',
          },
        ],
        pathGroupsExcludedImportTypes: ['builtin'],
        'newlines-between': 'always',
        alphabetize: {
          order: 'asc',
          caseInsensitive: true,
        },
      }],

      // @stylistic

      [`${ stylistic }/array-bracket-newline`]: [
        'error',
        'consistent',
      ],
      [`${ stylistic }/array-bracket-spacing`]: [
        'error',
        'never',
        {
          singleValue: false,
          objectsInArrays: false,
          arraysInArrays: false,
        },
      ],
      [`${ stylistic }/array-element-newline`]: ['error', 'consistent'],
      [`${ stylistic }/arrow-parens`]: ['error', 'as-needed'],
      [`${ stylistic }/arrow-spacing`]: [
        'error',
        {
          before: true,
          after: true,
        },
      ],
      [`${ stylistic }/block-spacing`]: ['error', 'always'],
      [`${ stylistic }/brace-style`]: [
        'error',
        'stroustrup',
        {
          allowSingleLine: true,
        },
      ],
      [`${ stylistic }/comma-dangle`]: [
        'error',
        {
          imports: 'always-multiline',
          exports: 'only-multiline',
          arrays: 'always-multiline',
          objects: 'always-multiline',
          functions: 'always-multiline',
        },
      ],
      [`${ stylistic }/comma-spacing`]: [
        'error',
        {
          before: false,
          after: true,
        },
      ],
      [`${ stylistic }/comma-style`]: ['error', 'last'],
      [`${ stylistic }/computed-property-spacing`]: ['error', 'never'],
      [`${ stylistic }/dot-location`]: ['error', 'property'],
      [`${ stylistic }/eol-last`]: ['error', 'always'],
      [`${ stylistic }/function-call-argument-newline`]: ['error', 'consistent'],
      [`${ stylistic }/function-call-spacing`]: ['error', 'never'],
      [`${ stylistic }/function-paren-newline`]: ['off', 'multiline-arguments'],
      [`${ stylistic }/generator-star-spacing`]: [
        'error',
        {
          before: true,
          after: true,
        },
      ],
      [`${ stylistic }/implicit-arrow-linebreak`]: ['off', 'beside'],
      [`${ stylistic }/indent`]: [
        'error',
        2,
        {
          FunctionDeclaration: { parameters: 'first' },
          FunctionExpression: { parameters: 'first' },
          CallExpression: { arguments: 'first' },
          ArrayExpression: 'first',
          ObjectExpression: 'first',
          ImportDeclaration: 'first',
          VariableDeclarator: 'first',
          MemberExpression: 1,
          SwitchCase: 1,
          flatTernaryExpressions: false,
          ignoredNodes: [
            'TSTypeParameterInstantiation',
            'FunctionExpression',
            'PropertyDefinition[decorators]',
          ],
          ignoreComments: false,
        },
      ],
      [`${ stylistic }/key-spacing`]: [
        'error',
        {
          multiLine: {
            afterColon: true,
            beforeColon: false,
          },
        },
      ],
      [`${ stylistic }/keyword-spacing`]: [
        'error',
        {
          before: true,
          after: true,
        },
      ],
      [`${ stylistic }/line-comment-position`]: [
        'off',
        {
          position: 'above',
        },
      ],
      [`${ stylistic }/linebreak-style`]: ['error', 'unix'],
      [`${ stylistic }/lines-around-comment`]: [
        'error',
        {
          beforeBlockComment: true,
          afterBlockComment: false,
          allowBlockStart: true,
          allowBlockEnd: true,
          allowClassStart: false,
          allowClassEnd: false,
          allowObjectStart: true,
          allowObjectEnd: false,
          allowArrayStart: false,
          allowArrayEnd: false,
        },
      ],
      [`${ stylistic }/lines-between-class-members`]: [
        'error',
        {
          enforce: [
            { blankLine: 'always', prev: 'method', next: 'method' },
            { blankLine: 'always', prev: 'field', next: 'method' },
          ],
        },
        {
          exceptAfterSingleLine: true,
        },
      ],
      [`${ stylistic }/max-len`]: [
        'error',
        {
          code: 200,
          ignoreComments: true,
          ignoreRegExpLiterals: true,
          ignoreStrings: true,
          ignoreTemplateLiterals: true,
          ignoreUrls: true,
        },
      ],
      [`${ stylistic }/max-statements-per-line`]: [
        'error',
        {
          max: 2,
        },
      ],
      [`${ stylistic }/multiline-comment-style`]: ['error', 'separate-lines'],
      [`${ stylistic }/multiline-ternary`]: ['error', 'always-multiline'],
      [`${ stylistic }/new-parens`]: ['error', 'always'],
      [`${ stylistic }/newline-per-chained-call`]: [
        'error',
        {
          ignoreChainWithDepth: 3,
        },
      ],
      [`${ stylistic }/no-confusing-arrow`]: [
        'off',
        {
          allowParens: true,
          onlyOneSimpleParam: true,
        },
      ],
      [`${ stylistic }/no-extra-parens`]: ['error', 'all'],
      [`${ stylistic }/no-extra-semi`]: 'error',
      [`${ stylistic }/no-mixed-operators`]: 'error',
      [`${ stylistic }/no-mixed-spaces-and-tabs`]: 'error',
      [`${ stylistic }/no-multi-spaces`]: 'error',
      [`${ stylistic }/no-multiple-empty-lines`]: [
        'error',
        {
          max: 1,
        },
      ],
      [`${ stylistic }/no-tabs`]: 'error',
      [`${ stylistic }/no-trailing-spaces`]: 'error',
      [`${ stylistic }/no-whitespace-before-property`]: 'error',
      [`${ stylistic }/nonblock-statement-body-position`]: [
        'error',
        'beside',
        {
          overrides: {
            while: 'below',
            for: 'below',
          },
        },
      ],
      [`${ stylistic }/object-curly-newline`]: [
        'error',
        {
          ObjectExpression: { consistent: true },
          ObjectPattern: { consistent: true },
          ImportDeclaration: { multiline: true },
          ExportDeclaration: { multiline: true, minProperties: 3 },
        },
      ],
      [`${ stylistic }/object-curly-spacing`]: ['error', 'always'],
      [`${ stylistic }/object-property-newline`]: [
        'off',
        {
          allowMultiplePropertiesPerLine: true,
          allowAllPropertiesOnSameLine: true,
        },
      ],
      [`${ stylistic }/one-var-declaration-per-line`]: 'error',
      [`${ stylistic }/operator-linebreak`]: [
        'error',
        'none',
        {
          overrides: {
            '||': 'before',
            '&&': 'before',
            '??': 'before',
            '?': 'before',
            ':': 'before',
            '&': 'before',
            '|': 'before',
            '=': 'after',
          },
        },
      ],
      [`${ stylistic }/padded-blocks`]: [
        'error',
        {
          classes: 'always',
        },
      ],
      [`${ stylistic }/padding-line-between-statements`]: [
        'error',
        {
          blankLine: 'always',
          prev: ['const', 'let', 'var'],
          next: '*',
        },
        {
          blankLine: 'any',
          prev: ['const', 'let', 'var'],
          next: ['const', 'let', 'var'],
        },
        {
          blankLine: 'never',
          prev: ['case', 'default'],
          next: '*',
        },
        {
          blankLine: 'always',
          prev: 'import',
          next: '*',
        },
        {
          blankLine: 'any',
          prev: 'import',
          next: 'import',
        },
      ],
      [`${ stylistic }/quote-props`]: ['error', 'as-needed'],
      [`${ stylistic }/quotes`]: ['error', 'single'],
      [`${ stylistic }/rest-spread-spacing`]: ['error', 'never'],
      [`${ stylistic }/semi`]: ['error', 'never'],
      [`${ stylistic }/semi-spacing`]: [
        'error',
        {
          before: false,
          after: true,
        },
      ],
      [`${ stylistic }/space-before-blocks`]: 'error',
      [`${ stylistic }/space-before-function-paren`]: [
        'error',
        {
          anonymous: 'always',
          named: 'always',
          asyncArrow: 'always',
        },
      ],
      [`${ stylistic }/space-in-parens`]: ['error', 'never'],
      [`${ stylistic }/space-infix-ops`]: 'error',
      [`${ stylistic }/space-unary-ops`]: 'error',
      [`${ stylistic }/switch-colon-spacing`]: [
        'error',
        {
          before: false,
          after: true,
        },
      ],
      [`${ stylistic }/template-curly-spacing`]: ['error', 'always'],
      [`${ stylistic }/wrap-iife`]: ['error', 'inside'],
      [`${ stylistic }/wrap-regex`]: 'error',
      [`${ stylistic }/yield-star-spacing`]: ['error', 'both'],

      [`${ stylistic }/type-annotation-spacing`]: [
        'error',
        {
          before: false,
          after: true,
          overrides: {
            arrow: 'ignore',
          },
        },
      ],

      // @typescript-eslint

      [`${ lintTS }/no-duplicate-enum-values`]: 'error',
      [`${ lintTS }/await-thenable`]: 'error',
      [`${ lintTS }/no-floating-promises`]: 'error',
      [`${ lintTS }/no-misused-promises`]: 'error',
      [`${ lintTS }/no-unnecessary-type-assertion`]: 'error',
      [`${ lintTS }/only-throw-error`]: 'error',
      [`${ lintTS }/no-unused-vars`]: ['warn'],
      [`${ lintTS }/consistent-type-imports`]: [
        'error',
        {
          prefer: 'no-type-imports',
        },
      ],
    },
  },
  {
    /**
     * Config files run straight in Node with type stripping, so a type-only symbol
     * imported as a value fails at runtime there: they need `import type`.
     */
    files: ['**/*.config.ts'],
    rules: {
      [`${ lintTS }/consistent-type-imports`]: [
        'error',
        {
          prefer: 'type-imports',
        },
      ],
    },
  },
  {
    /**
     * The examples emit decorator metadata, under which a type in a decorated signature must be imported with
     * `import type` (TS1272), so `tsc` decides there instead of a preference either way.
     */
    files: ['examples/**/*.ts'],
    ignores: ['examples/**/*.config.ts'],
    rules: {
      [`${ lintTS }/consistent-type-imports`]: 'off',
    },
  },
  {
    /**
     * An app provider's public method reports its own errors, whoever calls it, so no call path relies on another
     * method's `TryCatch`. A `TryCatch` reports an issue once, so covering an already covered call logs nothing twice.
     */
    files: ['examples/apps/**/*.provider.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          message: 'A public method of an app provider carries `@Method.TryCatch`',
          selector: [
            'ClassDeclaration[decorators.0.expression.callee.name="Injectable"] > ClassBody > ',
            'MethodDefinition[kind="method"][static=false]',
            ':not([accessibility="private"]):not([accessibility="protected"]):not([key.type="PrivateIdentifier"])',
            ':not(:has(Decorator MemberExpression[property.name="TryCatch"]))',
          ].join(''),
        },
      ],
    },
  },
)

export default config

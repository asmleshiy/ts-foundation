# ts-foundation

TypeScript building blocks published as small, tree-shakeable packages.

| Package                                      | Description                                                                                            |
|----------------------------------------------|--------------------------------------------------------------------------------------------------------|
| [`@ts-foundation/core`](packages/core)       | Types, helpers, exceptions, operators, decorators, stores and lifecycle, a subpath export per feature  |
| [`@ts-foundation/schema`](packages/schema)   | Class fields that validate, convert and document themselves                                            |
| [`@ts-foundation/config`](packages/config)   | Typed configuration from the environment on schema classes: checked at once, listed for docs           |
| [`@ts-foundation/openapi`](packages/openapi) | OpenAPI 3.1 documents and a Scalar API reference from schema classes                                   |
| [`@ts-foundation/redis`](packages/redis)     | Redis adapters for the core stores: cache, lock, rate, queue and bus, cluster-safe                     |
| [`@ts-foundation/otel`](packages/otel)       | OpenTelemetry for the core decorators: spans, span events and metrics                                  |

Every subpath ships ESM and CommonJS builds with matching type declarations.

## Development

Requires Node 22.18+ or 24 (`.nvmrc` pins 24) and pnpm via Corepack (`corepack enable`).

```sh
pnpm install
pnpm verify          # lint → typecheck → test → build → publint/attw
```

| Script                   | What it does                                                       |
|--------------------------|--------------------------------------------------------------------|
| `pnpm build`             | Builds every package with tsdown                                   |
| `pnpm typecheck`         | Type-checks sources, tests and configs with TypeScript 7           |
| `pnpm lint` / `lint:fix` | ESLint with the stylistic rules                                    |
| `pnpm test`              | Vitest: runtime specs (`*.spec.ts`) and type specs (`*.spec-d.ts`) |
| `pnpm test:coverage`     | Same, with v8 coverage                                             |
| `pnpm check:publish`     | publint + are-the-types-wrong against the built packages           |
| `pnpm changeset`         | Records a change for the next release                              |

### TypeScript versions

`tsc` is TypeScript 7 (the native compiler, installed as `typescript-7`). Sources are written for
`isolatedDeclarations`, so tsdown emits declarations with oxc and needs no compiler API. typescript-eslint
still needs the TypeScript 6 JavaScript API and gets it through the `typescript` alias to
`@typescript/typescript6`; drop the alias once typescript-eslint supports TypeScript 7.

## Releasing

1. Add a changeset to the PR: `pnpm changeset`.
2. On merge to `master`, the Release workflow opens a "Version Packages" PR.
3. Merging that PR publishes the bumped packages to npm with provenance.

## License

MIT

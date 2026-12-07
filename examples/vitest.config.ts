import { fileURLToPath } from 'node:url'

import { defineConfig } from 'vitest/config'

const pathOf = (path: string): string => fileURLToPath(new URL(path, import.meta.url))

const config = defineConfig({
  oxc: {
    decorator: {
      emitDecoratorMetadata: true,
      legacy: true,
    },
  },
  resolve: {
    alias: [
      {
        find: /^@examples\/project\/instrumentation$/,
        replacement: pathOf('libs/project/src/instrumentation.ts'),
      },
      {
        find: /^@examples\/(.+)$/,
        replacement: pathOf('libs/$1/src/index.ts'),
      },
      {
        find: /^@packages\/auth\/api-key$/,
        replacement: pathOf('libs/packages/auth/src/features/api-key/index.ts'),
      },
      {
        find: /^@packages\/auth\/session$/,
        replacement: pathOf('libs/packages/auth/src/features/session/index.ts'),
      },
      {
        find: /^@packages\/(.+)$/,
        replacement: pathOf('libs/packages/$1/src/index.ts'),
      },
      {
        find: /^@ts-foundation\/config$/,
        replacement: pathOf('../packages/config/src/index.ts'),
      },
      {
        find: /^@ts-foundation\/core\/(.+)$/,
        replacement: pathOf('../packages/core/src/$1/index.ts'),
      },
      {
        find: /^@ts-foundation\/openapi$/,
        replacement: pathOf('../packages/openapi/src/index.ts'),
      },
      {
        find: /^@ts-foundation\/otel$/,
        replacement: pathOf('../packages/otel/src/index.ts'),
      },
      {
        find: /^@ts-foundation\/redis$/,
        replacement: pathOf('../packages/redis/src/index.ts'),
      },
      {
        find: /^@ts-foundation\/schema$/,
        replacement: pathOf('../packages/schema/src/index.ts'),
      },
      {
        find: /^@ts-foundation\/stores-contract$/,
        replacement: pathOf('../packages/stores-contract/src/index.ts'),
      },
      {
        find: /^@ts-foundation\/core$/,
        replacement: pathOf('../packages/core/src/index.ts'),
      },
    ],
  },
  test: {
    env: { OTEL_SDK_DISABLED: 'true' },
    globalSetup: pathOf('vitest.global-setup.ts'),
    include: [
      'apps/*/test/**/*.spec.ts',
      'libs/*/src/**/__tests__/*.spec.ts',
      'libs/packages/*/src/**/__tests__/*.spec.ts',
    ],
    root: pathOf('.'),
  },
})

export default config

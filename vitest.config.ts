import { fileURLToPath } from 'node:url'

import type { ViteUserConfig } from 'vitest/config'
import { defineConfig } from 'vitest/config'

const config: ViteUserConfig = defineConfig({
  resolve: {
    alias: [
      {
        find: /^@ts-foundation\/core\/(.+)$/,
        replacement: fileURLToPath(new URL('./packages/core/src/$1/index.ts', import.meta.url)),
      },
      {
        find: /^@ts-foundation\/openapi$/,
        replacement: fileURLToPath(new URL('./packages/openapi/src/index.ts', import.meta.url)),
      },
      {
        find: /^@ts-foundation\/schema$/,
        replacement: fileURLToPath(new URL('./packages/schema/src/index.ts', import.meta.url)),
      },
      {
        find: /^@ts-foundation\/stores-contract$/,
        replacement: fileURLToPath(new URL('./packages/stores-contract/src/index.ts', import.meta.url)),
      },
      {
        find: /^@ts-foundation\/core$/,
        replacement: fileURLToPath(new URL('./packages/core/src/index.ts', import.meta.url)),
      },
    ],
  },
  test: {
    include: ['packages/*/src/**/__tests__/**/*.spec.ts', 'packages/*/test/**/*.spec.ts'],
    passWithNoTests: true,
    typecheck: {
      enabled: true,
      include: ['packages/*/src/**/__tests__/**/*.spec-d.ts'],
      tsconfig: './tsconfig.json',
    },
    coverage: {
      provider: 'v8',
      include: ['packages/*/src/**/*.ts'],
      exclude: ['**/__tests__/**'],
    },
  },
})

export default config

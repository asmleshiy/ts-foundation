import { fileURLToPath } from 'node:url'

import type { ViteUserConfig } from 'vitest/config'
import { defineConfig } from 'vitest/config'

const pathOf = (path: string): string => fileURLToPath(new URL(path, import.meta.url))

const config: ViteUserConfig = defineConfig({
  resolve: {
    alias: [
      {
        find: /^@ts-foundation\/core\/(.+)$/,
        replacement: pathOf('./.tmp/bench/core/$1/index.mjs'),
      },
      {
        find: /^@ts-foundation\/schema$/,
        replacement: pathOf('./.tmp/bench/schema/index.mjs'),
      },
      {
        find: /^zod$/,
        replacement: pathOf('./packages/schema/node_modules/zod'),
      },
    ],
  },
  test: {
    benchmark: {
      include: ['packages/*/bench/**/*.bench.ts'],
    },
    include: [],
  },
})

export default config

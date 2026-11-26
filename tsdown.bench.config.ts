import type { UserConfig } from 'tsdown'
import { defineConfig } from 'tsdown'

/**
 * Benchmarks run on bundled code: from source, Vitest's module runner adds an export getter to every call across
 * modules and inflates the decorators' cost two to three times.
 */
const config: UserConfig = defineConfig({
  deps: { neverBundle: ['zod'] },
  dts: false,
  entry: {
    'core/decorators/index': 'packages/core/src/decorators/index.ts',
    'core/exceptions/index': 'packages/core/src/exceptions/index.ts',
    'core/lifecycle/index': 'packages/core/src/lifecycle/index.ts',
    'core/stores/index': 'packages/core/src/stores/index.ts',
    'schema/index': 'packages/schema/src/index.ts',
  },
  format: ['esm'],
  outDir: '.tmp/bench',
  platform: 'node',
  tsconfig: 'tsconfig.json',
})

export default config

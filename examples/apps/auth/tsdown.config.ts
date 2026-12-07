import { defineConfig } from 'tsdown'

/**
 * The library's source is bundled in through the paths of `examples/tsconfig.json`, since its packages do not export
 * every subpath yet; the other dependencies stay external.
 */
const config = defineConfig({
  deps: { alwaysBundle: [/^@examples\//, /^@packages\//, /^@ts-foundation\//] },
  dts: false,
  entry: {
    instrumentation: 'src/instrumentation.ts',
    main: 'src/main.ts',
    'main.cli': 'src/main.cli.ts',
  },
  fixedExtension: false,
  format: ['esm'],
  platform: 'node',
  tsconfig: '../../tsconfig.json',
})

export default config

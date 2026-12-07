import type { UserConfig } from 'tsdown'
import { defineConfig } from 'tsdown'

const config: UserConfig = defineConfig({
  entry: {
    index: 'src/index.ts',
  },
  format: ['esm', 'cjs'],
  fixedExtension: false,
  platform: 'node',
  dts: {
    generator: 'oxc',
  },
})

export default config

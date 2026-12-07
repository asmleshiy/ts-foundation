import type { UserConfig } from 'tsdown'
import { defineConfig } from 'tsdown'

const config: UserConfig = defineConfig({
  entry: {
    index: 'src/index.ts',
    'types/index': 'src/types/index.ts',
    'utils/index': 'src/utils/index.ts',
    'exceptions/index': 'src/exceptions/index.ts',
    'operators/index': 'src/operators/index.ts',
    'decorators/index': 'src/decorators/index.ts',
    'stores/index': 'src/stores/index.ts',
    'lifecycle/index': 'src/lifecycle/index.ts',
  },
  format: ['esm', 'cjs'],
  platform: 'neutral',
  dts: {
    generator: 'oxc',
  },
})

export default config

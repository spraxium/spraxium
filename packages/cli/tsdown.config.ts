import { defineConfig } from 'tsdown';

export default defineConfig(({ watch }) => ({
  entry: ['src/index.ts', 'src/swc.loader.ts', 'src/swc.hooks.ts'],
  format: ['esm'],
  outExtensions: () => ({ js: '.js' }),
  dts: false,
  clean: !watch,
  platform: 'node',
}));

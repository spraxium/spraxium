import { defineConfig } from 'tsdown';

export default defineConfig(({ watch }) => ({
  entry: ['src/index.ts'],
  format: ['esm'],
  fixedExtension: false,
  dts: true,
  clean: !watch,
  sourcemap: true,
  hash: false,
}));

import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: ['src/index.ts', 'src/schedule.plugin.ts'],

  format: ['esm'],
  fixedExtension: false,

  dts: true,

  clean: true,
  sourcemap: true,
  hash: false,
});

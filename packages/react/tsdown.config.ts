import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm', 'cjs'],
  dts: true,
  clean: true,
  treeshake: true,
  sourcemap: true,
  // Adapter for browser and SSR; react and @teams-logger/core stay external (auto-externalized as
  // peer/runtime deps).
  platform: 'neutral',
  // Validate the published package shape and type resolution after each build.
  publint: true,
  attw: true,
});

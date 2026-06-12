import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm', 'cjs'],
  dts: true,
  clean: true,
  treeshake: true,
  sourcemap: true,
  // core 不依賴任何執行期套件，全部打包進來（目前為空）。
  platform: 'neutral',
  // Validate the published package shape and type resolution after each build.
  publint: true,
  attw: true,
});

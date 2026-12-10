import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

// GitHub Pages serves project sites from /<repo>/. Override with VITE_BASE if the repo is renamed.
export default defineConfig(({ command }) => ({
  base: command === 'build' ? (process.env.VITE_BASE ?? '/sun-map-explorer/') : '/',
  plugins: [vue()],
  build: { chunkSizeWarningLimit: 1300 },
  worker: { format: 'es' },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
}))

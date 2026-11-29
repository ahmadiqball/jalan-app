import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

// Unit tests for the pure logic (split bill, packing, sync merge). Nuxt isn't
// booted, so only the two path aliases those files use are mapped.
export default defineConfig({
  resolve: {
    alias: {
      '~': fileURLToPath(new URL('./app', import.meta.url)),
      '#shared': fileURLToPath(new URL('./shared', import.meta.url)),
    },
  },
  test: { include: ['tests/**/*.test.ts'] },
})

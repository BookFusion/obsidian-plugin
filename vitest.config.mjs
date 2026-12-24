import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const resolve = (path) => fileURLToPath(new URL(path, import.meta.url))

export default defineConfig({
  resolve: {
    alias: [
      // The `obsidian` package only contains type definitions.
      { find: /^obsidian$/, replacement: resolve('./tests/support/obsidian.ts') },
      { find: /^src\//, replacement: resolve('./src/') }
    ]
  },
  test: {
    include: ['tests/**/*.test.ts'],
    mockReset: true
  }
})

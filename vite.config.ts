/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: {
    // A API libera CORS só para esta porta; o proxy mantém o cookie na mesma origem.
    port: 5173,
    strictPort: true,
    proxy: { '/api': 'http://localhost:5142' },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
  },
})

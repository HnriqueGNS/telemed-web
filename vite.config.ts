/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: {
    // A API libera CORS só para esta porta; o proxy mantém o cookie na mesma origem.
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': 'http://localhost:5142',
      // Vídeo da teleconsulta: o LiveKit de desenvolvimento (docker compose do telemed) no mesmo domínio, como em produção.
      '/rtc': { target: 'http://localhost:7880', ws: true },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
  },
})

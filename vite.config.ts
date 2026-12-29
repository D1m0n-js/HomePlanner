import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: './', // działa z dowolnego podkatalogu na hostingu statycznym
  plugins: [react()],
  build: { chunkSizeWarningLimit: 2500 },
})

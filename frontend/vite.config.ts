import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  // Relative asset paths so dist/index.html also works when served from a sub-folder (Live Server)
  base: './',
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': '/src' } },
  server: {
    proxy: { '/api': 'http://localhost:3000' },
  },
})

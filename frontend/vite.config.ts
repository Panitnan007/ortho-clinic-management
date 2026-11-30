import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig(({ mode }) => ({
  // Static build (Live Server, hash routes): relative asset paths so dist/index.html works from a sub-folder.
  // Normal build (nginx / Docker, real URLs like /patients/3): absolute paths, or deep-link refreshes break.
  base: mode === 'static' ? './' : '/',
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': '/src' } },
  server: {
    proxy: { '/api': process.env.API_PROXY ?? 'http://localhost:3000' },
  },
}))

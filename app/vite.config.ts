import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // `npm run dev` serves the UI with hot reload and forwards API calls to the family server (npm start).
  server: { proxy: { '/api': { target: 'http://localhost:8787', changeOrigin: false } } },
})

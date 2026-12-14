import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const proxy = {
  '/api': 'http://127.0.0.1:38410',
  '/assets/products': 'http://127.0.0.1:38410',
}

const allowedHosts = ['velkioadmin.seba3567.cl']

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: '127.0.0.1',
    port: 38430,
    strictPort: true,
    allowedHosts,
    proxy,
  },
  preview: {
    host: '127.0.0.1',
    port: 38430,
    strictPort: true,
    allowedHosts,
    proxy,
  },
})

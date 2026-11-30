import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// En desarrollo, /api se redirige a la API de C#: el celular o la tablet (http://IP-de-tu-PC:5183)
// no necesitan saber dónde está el backend.
export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5183,
    strictPort: true,
    proxy: { '/api': { target: 'http://localhost:5180', changeOrigin: true } },
  },
})

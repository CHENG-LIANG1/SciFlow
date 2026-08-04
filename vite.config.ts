import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  define: {
    __SCIFLOW_DEMO_MODE__: JSON.stringify(process.env.VERCEL === '1' || process.env.VITE_DEMO_MODE === 'true'),
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
})

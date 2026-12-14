import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { z } from 'zod'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), ['WEB_PORT', 'API_PORT'])
  const port = z.coerce.number().int().min(1).max(65535)
  const target = 'http://127.0.0.1:' + port.parse(env.API_PORT ?? 3000)
  return {
    plugins: [react(), tailwindcss()],
    server: {
      fs: { deny: ['.env', '.env.*', '*.{crt,pem,key}', '**/.git/**', '**/storage/**', '**/*.mail'] },
      port: port.parse(env.WEB_PORT ?? 5173), strictPort: true,
      proxy: { '/api': target, '/media': target },
    },
    test: { environment: 'jsdom' },
  }
})

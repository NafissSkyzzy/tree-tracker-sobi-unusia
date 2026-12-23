import path from 'node:path'
import { fileURLToPath } from 'node:url'
import fs from 'node:fs'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const rootDir = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig(({ command }) => {
  const isServe = command === 'serve'

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(rootDir, 'src'),
      },
    },
    server: {
      host: '0.0.0.0',
      port: 5173,
      strictPort: true,
      ...(isServe
        ? {
            https: {
              key: fs.readFileSync(path.resolve(rootDir, 'certs/tree-tracker-key.pem')),
              cert: fs.readFileSync(path.resolve(rootDir, 'certs/tree-tracker.pem')),
            },
          }
        : {}),
    },
  }
})

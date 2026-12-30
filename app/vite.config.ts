import react from '@vitejs/plugin-react'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

const outputDirectory = fileURLToPath(new URL('./dist/', import.meta.url))

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'makidex-precache-assets',
      apply: 'build',
      closeBundle() {
        const assetPaths = readdirSync(new URL('./dist/assets/', import.meta.url))
          .map((asset) => `/assets/${asset}`)
        const precacheUrls = ['/', '/index.html', '/manifest.webmanifest', '/app-icon.svg', ...assetPaths]
        const workerPath = `${outputDirectory}/sw.js`
        const worker = readFileSync(workerPath, 'utf8')
          .replace("const PRECACHE_URLS = ['/']", `const PRECACHE_URLS = ${JSON.stringify(precacheUrls)}`)
        writeFileSync(workerPath, worker)
      },
    },
  ],
})

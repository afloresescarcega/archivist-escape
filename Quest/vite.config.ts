import { readFileSync } from 'node:fs'
import basicSsl from '@vitejs/plugin-basic-ssl'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

const icons = ['icon-192.png', 'icon-512.png']

// Lets the Quest Browser install the game as an app in the headset's library.
function manifest(): Plugin {
  const source = JSON.stringify(
    {
      name: 'The Last Index',
      short_name: 'Last Index',
      description: 'A spatial puzzle game in the drowned archive of Pelagos.',
      start_url: './',
      scope: './',
      display: 'standalone',
      orientation: 'landscape',
      background_color: '#061518',
      theme_color: '#061518',
      icons: icons.map((name) => ({ src: `icons/${name}`, sizes: name.match(/\d+/)![0] + 'x' + name.match(/\d+/)![0], type: 'image/png', purpose: 'any' })),
    },
    null,
    2,
  )
  const read = (name: string) => readFileSync(new URL(`./icons/${name}`, import.meta.url))
  return {
    name: 'last-index-manifest',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split('?')[0] ?? ''
        if (path.endsWith('/manifest.webmanifest')) {
          res.setHeader('Content-Type', 'application/manifest+json')
          res.end(source)
        } else if (icons.some((i) => path.endsWith(`/icons/${i}`))) {
          res.setHeader('Content-Type', 'image/png')
          res.end(read(path.split('/').pop()!))
        } else next()
      })
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'manifest.webmanifest', source })
      for (const name of icons) this.emitFile({ type: 'asset', fileName: `icons/${name}`, source: read(name) })
    },
  }
}

// Art and audio ship from the visionOS target unchanged. Only the decoded
// lightmap UV files and the install icons live in this folder.
export default defineConfig(({ command }) => ({
  base: './',
  publicDir: '../Game/Resources',
  // WebXR needs a secure context. The self-signed certificate lets the headset
  // reach the dev server over Wi-Fi.
  plugins: [manifest(), ...(command === 'serve' && !process.env.VITEST ? [basicSsl()] : [])],
  server: { host: true, fs: { allow: ['..'] } },
  preview: { host: true },
  worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
  test: { include: ['tests/**/*.test.ts'] },
}))

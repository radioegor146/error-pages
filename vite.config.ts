/* eslint-disable unicorn/prefer-module */
import { readdirSync } from 'node:fs'
import path from 'node:path'
import { defineConfig } from 'vite'

const pagesPath = path.join(__dirname, 'src', 'pages')

export default defineConfig({
  build: {
    emptyOutDir: true,
    outDir: path.join(__dirname, 'dist'),
    rollupOptions: {
      input: readdirSync(pagesPath).filter(entry => entry.endsWith('.html'))
        .map(entry => path.join(pagesPath, entry))
    }
  },
  root: pagesPath
})

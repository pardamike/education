import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'electron-vite'

export default defineConfig({
  main: {},
  preload: {},
  renderer: {
    resolve: {
      alias: { '@content': resolve(__dirname, 'content') }
    },
    // content/ sits beside src/, outside the renderer root, so the dev server must be allowed to read it.
    server: { fs: { allow: [resolve(__dirname)] } },
    // Every clip, picture and model stays a file beside the page instead of text inside the script, which keeps the script small to load.
    build: { assetsInlineLimit: 0, minify: true },
    plugins: [react()]
  }
})

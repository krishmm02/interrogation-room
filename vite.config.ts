import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import generouted from '@generouted/react-router/plugin'
import checker from 'vite-plugin-checker'
import { prerender } from './prerender.ts'

export default defineConfig({
  plugins: [
    react(),
    generouted(),
    // Prerenders the public pages listed in src/prerender-entry.tsx into static
    // HTML at `vite build`, and writes sitemap.xml + the robots.txt Sitemap line.
    prerender(),
    // Runs the Rules of Hooks lint (eslint.config.js) during dev and build.
    checker({
      eslint: {
        lintCommand: 'eslint .',
        useFlatConfig: true,
      },
    }),
  ],
  // prerender.ts reads and writes the client build here.
  build: { outDir: 'dist/client' },
  // `npm run dev` serves the site; run `vercel dev` to also serve /api.
  server: { port: 5173 },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  optimizeDeps: {
    entries: ['./index.html', './src/pages/**/*.tsx'],
  },
})

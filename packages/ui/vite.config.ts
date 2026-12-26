import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

// Overridable so a second copy of the app can run beside the default one.
const uiPort = Number(process.env.UI_PORT ?? 8742)
const apiTarget = process.env.API_PROXY_TARGET ?? 'http://localhost:8741'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      // Point directly at core's TypeScript source so Vite/esbuild can
      // statically analyse ESM exports. This avoids importing the CJS
      // dist output (which uses dynamic Object.defineProperty re-exports
      // that Rollup cannot statically parse).
      '@diagram-builder/core': path.resolve(__dirname, '../core/src/index.ts'),
    },
  },
  server: {
    port: uiPort,
    strictPort: true,
    proxy: {
      '/api': {
        target: apiTarget,
        changeOrigin: true,
      },
      '/socket.io': {
        target: apiTarget,
        changeOrigin: true,
        ws: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
    // No `rollupOptions.output.manualChunks`: the object form (react / react-router / three) merged
    // React into the three.js chunk and left an empty react chunk, and the production bundle
    // then threw "Cannot set properties of undefined (setting '__DOM_INTERNALS_...')" and showed
    // a blank page. Development was unaffected. Pages are still split by React.lazy.
  },
})

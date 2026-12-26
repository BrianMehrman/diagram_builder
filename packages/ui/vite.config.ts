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
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom'],
          'react-router': ['react-router', 'react-router-dom'],
          three: ['three', '@react-three/fiber', '@react-three/drei'],
        },
      },
    },
  },
})

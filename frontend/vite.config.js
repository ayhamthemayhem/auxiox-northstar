import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// base './' keeps all asset URLs relative so the built bundle works
// from pywebview's local file server inside the packaged app.
export default defineConfig({
  plugins: [vue()],
  base: './',
  build: {
    outDir: '../src/northstar/ui',
    emptyOutDir: true,
  },
})

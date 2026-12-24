import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: 'serve',
  },
  plugins: [react()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three-core', test: /node_modules[\\/]three[\\/]/, priority: 3, maxSize: 450_000 },
            { name: 'r3f-vendor', test: /node_modules[\\/](?:@react-three|three-stdlib|camera-controls)[\\/]/, priority: 2, maxSize: 450_000 },
            { name: 'theatre-vendor', test: /node_modules[\\/]@theatre[\\/]/, priority: 1, maxSize: 350_000 },
          ],
        },
      },
    },
  },
})

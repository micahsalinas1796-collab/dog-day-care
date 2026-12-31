import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(({mode}) => {
  return {
    plugins: [react()],
    // The single-page build carries its fonts inside the CSS.
    // Older iPhones (iOS 15 and up) can run it too.
    build: {target: ['es2020', 'safari15'], assetsInlineLimit: mode === 'single' ? 1e6 : 4096, chunkSizeWarningLimit: 1200, outDir: mode === 'single' ? 'dist/single' : 'dist'},
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});

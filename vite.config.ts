import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  // Relative URLs work from a sub-path on the web and from the Capacitor WebView.
  base: './',
  plugins: [react()],
  build: {
    target: 'es2022',
    // Models and pictures stay separate files, so the code starts sooner.
    assetsInlineLimit: (file) => (/\.(glb|webp)$/.test(file) ? false : undefined),
    chunkSizeWarningLimit: 900,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three', test: /node_modules[\\/]three[\\/]/ },
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler|@react-three)[\\/]/ },
          ],
        },
      },
    },
  },
});

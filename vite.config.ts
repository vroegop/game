import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  // Relative URLs work from a sub-path on the web and from the Capacitor WebView.
  base: './',
  plugins: [react()],
  build: {
    target: 'es2022',
    // Models stay separate files, so the loading screen can report progress.
    assetsInlineLimit: (file) => (file.endsWith('.glb') ? false : undefined),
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

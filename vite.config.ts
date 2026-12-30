import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/** Tells versions apart in the feedback of testers, for example "0.1.0 (ddc612d)". */
function version(): string {
  const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
  try {
    return `${version} (${execSync('git rev-parse --short=7 HEAD', { encoding: 'utf8' }).trim()})`;
  } catch {
    return version;
  }
}

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(version()) },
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

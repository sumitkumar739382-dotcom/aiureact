import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

function syncStylesheet(targetPath: string): void {
  const srcCss = path.resolve(__dirname, 'src/styles/style.css');
  if (!fs.existsSync(srcCss)) {
    return;
  }
  const next = fs.readFileSync(srcCss);
  const same = fs.existsSync(targetPath) && Buffer.compare(fs.readFileSync(targetPath), next) === 0;
  if (!same) {
    fs.mkdirSync(path.dirname(targetPath), {recursive: true});
    fs.writeFileSync(targetPath, next);
  }
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      // Keeps /css/style.css generated from src/styles/style.css (single source
      // of truth) for standalone static pages (privacy.html, offline.html,
      // 404.html) and the service worker precache in public/sw.js.
      {
        name: 'sync-public-stylesheet',
        buildStart(): void {
          syncStylesheet(path.resolve(__dirname, 'public/css/style.css'));
        },
        configureServer(): void {
          syncStylesheet(path.resolve(__dirname, 'public/css/style.css'));
        },
        closeBundle(error?: Error): void {
          if (error || !fs.existsSync(path.resolve(__dirname, 'dist'))) {
            return;
          }
          syncStylesheet(path.resolve(__dirname, 'dist/css/style.css'));
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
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

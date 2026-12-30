import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';

interface BundleChunkLike {
  type: 'chunk';
  fileName: string;
  name?: string;
  isEntry?: boolean;
  facadeModuleId?: string | null;
  imports: string[];
  dynamicImports: string[];
  viteMetadata?: {
    importedCss?: Set<string>;
  };
}

interface BundleAssetLike {
  type: 'asset';
  fileName: string;
  source?: string | Uint8Array;
}

function isAdminChunk(chunk: BundleChunkLike): boolean {
  if (chunk.name === 'AdminPage') return true;
  if (chunk.facadeModuleId && /[/\\]AdminPage\.tsx$/i.test(chunk.facadeModuleId)) return true;
  return /(?:^|\/)AdminPage-[^/]+\.js$/i.test(chunk.fileName);
}

function isAdminAssetPath(assetPath: string): boolean {
  return /(?:^|\/)AdminPage-[^/]+\.(?:m?js|css)$/i.test(assetPath);
}

function collectPublicPrecacheUrls(
  bundle: Record<string, BundleChunkLike | BundleAssetLike>,
): string[] {
  const chunks = new Map<string, BundleChunkLike>();
  const queue: string[] = [];
  const urls = new Set<string>();

  for (const [fileName, item] of Object.entries(bundle)) {
    if (item.type === 'chunk') {
      chunks.set(fileName, item);
      if (item.isEntry && !isAdminChunk(item)) {
        queue.push(fileName);
      }
    } else if (fileName === 'index.html' && typeof item.source === 'string') {
      for (const match of item.source.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)) {
        const assetUrl = match[1];
        if (!isAdminAssetPath(assetUrl)) {
          urls.add(assetUrl);
        }
      }
    }
  }

  const visited = new Set<string>();
  while (queue.length > 0) {
    const fileName = queue.shift()!;
    if (visited.has(fileName)) continue;
    visited.add(fileName);

    const chunk = chunks.get(fileName);
    if (!chunk || isAdminChunk(chunk)) continue;

    urls.add(`/${chunk.fileName.replace(/^\//, '')}`);
    if (chunk.viteMetadata?.importedCss) {
      for (const cssFile of chunk.viteMetadata.importedCss) {
        if (!isAdminAssetPath(cssFile)) {
          urls.add(`/${cssFile.replace(/^\//, '')}`);
        }
      }
    }

    for (const dep of chunk.imports) {
      if (!visited.has(dep)) queue.push(dep);
    }
    for (const dep of chunk.dynamicImports) {
      const target = chunks.get(dep);
      if (target && isAdminChunk(target)) continue;
      if (!visited.has(dep)) queue.push(dep);
    }
  }

  return [...urls].filter((u) => !isAdminAssetPath(u)).sort();
}

function swPrecacheManifestPlugin(): Plugin {
  let lastBuildId = 'dev';
  let lastUrls: string[] = [];

  return {
    name: 'sw-precache-manifest',
    apply: 'build',
    generateBundle(_options, bundle): void {
      lastUrls = collectPublicPrecacheUrls(
        bundle as unknown as Record<string, BundleChunkLike | BundleAssetLike>,
      );
      lastBuildId = crypto.createHash('sha256').update(lastUrls.join('\n')).digest('hex').slice(0, 12);
      this.emitFile({
        type: 'asset',
        fileName: 'sw-precache-manifest.json',
        source: JSON.stringify({buildId: lastBuildId, urls: lastUrls}, null, 2),
      });
    },
    closeBundle(error?: Error): void {
      if (error) return;
      const distSwPath = path.resolve(__dirname, 'dist/sw.js');
      if (!fs.existsSync(distSwPath)) return;
      const original = fs.readFileSync(distSwPath, 'utf8');
      const stamped = original
        .replace(/const BUILD_PRECACHE_ID = '[^']*';/, `const BUILD_PRECACHE_ID = ${JSON.stringify(lastBuildId)};`)
        .replace(
          /const BUILD_PRECACHE_URLS = \[\];/,
          `const BUILD_PRECACHE_URLS = ${JSON.stringify(lastUrls, null, 2)};`,
        );
      fs.writeFileSync(distSwPath, stamped, 'utf8');
    },
  };
}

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
      swPrecacheManifestPlugin(),
    ],
    // Pre-bundle all top-level runtime libraries at boot so lazy discovery
    // with HMR disabled cannot split React or shift .vite/deps hashes mid-session.
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'lucide-react',
        '@vercel/analytics/react',
      ],
    },
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'vendor',
                test: /[\\/]node_modules[\\/]lucide-react[\\/]|[\\/]src[\\/]data[\\/]universities\.ts$|[\\/]src[\\/]utils[\\/]gallery\.ts$/,
              },
            ],
          },
        },
      },
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      allowedHosts: ['.run.app'],
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});

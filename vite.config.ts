import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    base: './',
    build: {
      // GitHub Pages can publish the repository's /docs directory directly.
      outDir: 'docs',
      // Keep the checked-in comic images and catalog when rebuilding the app.
      emptyOutDir: false,
    },
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        buildStart() {
          const generatedAssets = path.resolve(__dirname, 'docs/assets');
          if (fs.existsSync(generatedAssets)) {
            fs.rmSync(generatedAssets, {recursive: true, force: true});
          }
        },
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'docs');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      {
        name: 'serve-docs-comics-dev',
        apply: 'serve',
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            const urlPath = (req.url || '').split('?')[0];
            if (urlPath.startsWith('/data/') || urlPath.startsWith('/comics/')) {
              const target = path.resolve(__dirname, 'docs', urlPath.slice(1));
              if (fs.existsSync(target) && fs.statSync(target).isFile()) {
                if (target.endsWith('.json')) res.setHeader('Content-Type', 'application/json; charset=utf-8');
                else if (target.endsWith('.jpg') || target.endsWith('.jpeg')) res.setHeader('Content-Type', 'image/jpeg');
                else if (target.endsWith('.png')) res.setHeader('Content-Type', 'image/png');
                fs.createReadStream(target).pipe(res);
                return;
              }
            }
            next();
          });
        },
      },
    ],
    resolve: {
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

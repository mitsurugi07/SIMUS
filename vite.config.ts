import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

function resolvePublicOrigin(): string {
  const explicit = String(process.env.VITE_PUBLIC_URL || '').trim();
  if (/^https?:\/\//i.test(explicit)) {
    return explicit.replace(/\/+$/, '');
  }
  const appUrl = String(process.env.APP_URL || '').trim();
  if (/^https?:\/\//i.test(appUrl) && !appUrl.includes('MY_APP_URL')) {
    return appUrl.replace(/\/+$/, '');
  }
  const vercelProd = String(process.env.VERCEL_PROJECT_PRODUCTION_URL || '').trim();
  if (vercelProd) {
    return `https://${vercelProd.replace(/^https?:\/\//i, '').replace(/\/+$/, '')}`;
  }
  const vercelUrl = String(process.env.VERCEL_URL || '').trim();
  if (vercelUrl) {
    return `https://${vercelUrl.replace(/^https?:\/\//i, '').replace(/\/+$/, '')}`;
  }
  return '';
}

export default defineConfig(() => {
  const publicOrigin = resolvePublicOrigin();

  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'inject-social-origin',
        transformIndexHtml(html: string): string {
          if (!publicOrigin) return html;
          return html
            .replace(
              /content="(\/assets\/aistudio\/logo_hitam_albirru_2bb7d91c\.jpeg|\/og-cover\.jpg)"/g,
              `content="${publicOrigin}$1"`
            )
            .replace(/<meta property="og:url" content="[^"]*" \/>/g, `<meta property="og:url" content="${publicOrigin}/" />`);
        },
      },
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

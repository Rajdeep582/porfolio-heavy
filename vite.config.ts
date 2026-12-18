import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * SITE_URL is used for canonical / Open Graph / sitemap URLs.
 * Set it in `.env.production` (VITE_SITE_URL=https://your-domain.vercel.app)
 * or change the fallback below. [PLACEHOLDER: final production domain]
 */
const FALLBACK_SITE_URL = 'https://rajdeep-biswas.vercel.app';

function seoFiles(siteUrl: string): Plugin {
  return {
    name: 'seo-files',
    transformIndexHtml: {
      order: 'pre',
      handler: (html) => html.replace(/%SITE_URL%/g, siteUrl),
    },
    generateBundle() {
      const today = new Date().toISOString().slice(0, 10);
      this.emitFile({
        type: 'asset',
        fileName: 'robots.txt',
        source: `User-agent: *\nAllow: /\n\nSitemap: ${siteUrl}/sitemap.xml\n`,
      });
      this.emitFile({
        type: 'asset',
        fileName: 'sitemap.xml',
        source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${siteUrl}/</loc><lastmod>${today}</lastmod><changefreq>monthly</changefreq><priority>1.0</priority></url>\n</urlset>\n`,
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  const siteUrl = (env.VITE_SITE_URL || FALLBACK_SITE_URL).replace(/\/$/, '');
  return {
    plugins: [react(), seoFiles(siteUrl)],
    build: {
      target: 'es2020',
      sourcemap: false,
      chunkSizeWarningLimit: 1200,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('preload-helper') || id.includes('commonjsHelpers')) return 'react';
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('postprocessing')) return 'postfx';
            if (id.includes('three') || id.includes('@react-three') || id.includes('troika') || id.includes('detect-gpu')) return 'three';
            if (id.includes('gsap') || id.includes('lenis') || id.includes('split-type')) return 'motion';
            if (id.includes('howler')) return 'audio';
            if (/node_modules\/(react|react-dom|scheduler|zustand|use-sync-external-store)\//.test(id)) return 'react';
            return undefined;
          },
        },
      },
    },
  };
});

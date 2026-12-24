import { defineConfig } from 'vite';

// Vercel sets VERCEL_PROJECT_PRODUCTION_URL. It becomes the custom domain once one is added.
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const siteUrl = host ? `https://${host}` : 'http://localhost:4173';

export default defineConfig({
  build: { target: 'es2022', chunkSizeWarningLimit: 700 },
  plugins: [{ name: 'site-url', transformIndexHtml: (html) => html.replaceAll('%SITE_URL%', siteUrl) }],
});

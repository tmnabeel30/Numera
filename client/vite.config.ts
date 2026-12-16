import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  // Absolute URLs in index.html (canonical, og:image) so WhatsApp/Google read them correctly.
  const siteUrl = (env.VITE_SITE_URL ?? '').replace(/\/$/, '');
  return {
    plugins: [
      react(),
      {
        name: 'numera-site-url',
        transformIndexHtml: (html) =>
          siteUrl
            ? html
                .replace('<link rel="canonical" href="/" />', `<link rel="canonical" href="${siteUrl}/" />`)
                .replace('<meta property="og:url" content="/" />', `<meta property="og:url" content="${siteUrl}/" />`)
                .replace('content="/og-cover.png"', `content="${siteUrl}/og-cover.png"`)
            : html,
      },
    ],
    server: { port: 5173 },
  };
});

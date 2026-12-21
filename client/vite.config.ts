import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  // Absolute URLs in index.html (canonical, og:image) so WhatsApp/Google read them correctly.
  const siteUrl = (env.VITE_SITE_URL ?? '').replace(/\/$/, '');
  // Open the connections the catalogue needs while the page script is still loading.
  const origins = [env.VITE_SUPABASE_URL, env.VITE_API_URL]
    .map((u) => {
      try {
        return u ? new URL(u).origin : '';
      } catch {
        return '';
      }
    })
    .filter((o) => o.startsWith('https://'));
  const preconnect = origins.map((o) => `<link rel="preconnect" href="${o}" crossorigin />`).join('\n    ');
  return {
    plugins: [
      react(),
      {
        name: 'numera-preconnect',
        transformIndexHtml: (html) =>
          preconnect ? html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    ${preconnect}`) : html,
      },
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

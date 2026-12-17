import 'dotenv/config';

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

export const env = {
  port: Number(process.env.PORT ?? 4000),
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
  supabaseUrl: required('SUPABASE_URL'),
  supabaseServiceKey: required('SUPABASE_SERVICE_KEY'),
  /** Public URL of the storefront — used in share links, sitemap, redirects. */
  clientUrl: (process.env.CLIENT_URL ?? 'http://localhost:5173').replace(/\/$/, ''),
  /** Web-push (owner new-order alerts). Empty strings disable push gracefully. */
  vapidPublicKey: process.env.VAPID_PUBLIC_KEY ?? '',
  vapidPrivateKey: process.env.VAPID_PRIVATE_KEY ?? '',
  vapidSubject: process.env.VAPID_SUBJECT ?? 'mailto:owner@example.com',
  /** ElevenLabs Image API (Numera Studio). Empty string disables the studio gracefully. */
  elevenLabsApiKey: process.env.ELEVENLABS_API_KEY ?? '',
  /**
   * Cloudflare Workers AI (free 10,000 Neurons/day). When both are set, Numera Studio
   * uses Cloudflare FLUX.2 instead of ElevenLabs.
   */
  cloudflareAccountId: (process.env.CLOUDFLARE_ACCOUNT_ID ?? '').trim(),
  cloudflareAiToken: (process.env.CLOUDFLARE_AI_TOKEN ?? '').trim(),
  /** Claude API key for AI product names in Numera Studio. Empty disables naming gracefully. */
  anthropicApiKey: (process.env.ANTHROPIC_API_KEY ?? '').trim(),
  cloudflareImageModel: (process.env.CLOUDFLARE_IMAGE_MODEL ?? '@cf/black-forest-labs/flux-2-klein-4b').trim(),
};

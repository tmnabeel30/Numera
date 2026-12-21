import Anthropic from '@anthropic-ai/sdk';
import { env } from '../env';
import { StudioError, type StudioCategory } from './studioService';

/**
 * Writes a short, luxurious catalogue name for a piece from its photo and the
 * owner's description (fabric, colour, work, pieces, occasion) using Claude.
 */

export interface NamingInput {
  category: StudioCategory;
  fabric: string;
  colour: string;
  work: string;
  pieces: string;
  occasion: string;
  notes?: string;
  imageUrl?: string;
}

const MODEL = 'claude-opus-5-5';

let client: Anthropic | null = null;

export function isNamingConfigured(): boolean {
  return env.anthropicApiKey.length > 0;
}

function getClient(): Anthropic {
  if (!isNamingConfigured()) {
    throw new StudioError(503, 'not_configured', 'AI naming is not set up yet: ANTHROPIC_API_KEY is missing on the server. Type a name instead.');
  }
  client ??= new Anthropic({ apiKey: env.anthropicApiKey, timeout: 45_000, maxRetries: 1 });
  return client;
}

/** Only our own Supabase Storage images are sent to Claude (never arbitrary URLs). */
function trustedImageUrl(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  try {
    const url = new URL(raw);
    const storageHost = new URL(env.supabaseUrl).host;
    return url.protocol === 'https:' && url.host === storageHost ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

const CATEGORY_LABEL: Record<StudioCategory, string> = {
  lehenga: 'lehenga',
  suit: 'Pakistani suit',
  abaya: 'abaya',
  gharara: 'gharara suit',
  sharara: 'sharara suit',
  patiala: 'Patiala suit',
  palazzo: 'palazzo suit',
  churidar: 'churidar suit',
  kameez: 'kameez',
  frock: 'frock',
  top: 'top',
};

const SYSTEM = [
  'You name pieces for Numera, an upscale women\'s ethnic-wear boutique in Delhi (Pakistani suits, gharara, sharara, Patiala, palazzo and churidar suits, kameez, frocks, tops, lehengas and abayas).',
  'Write ONE product name that sounds expensive, elegant and evocative, like a couture label\'s catalogue: e.g. "Zehra Emerald Velvet Lehenga", "Noor-e-Saba Ivory Chikankari Suit", "Midnight Mehrunisa Nida Abaya".',
  'Rules: 3 to 6 words, under 48 characters. Usually an Urdu/Persian-inspired evocative word or name, then the colour, then the fabric or signature work, then the garment type.',
  'Stay true to the facts given and what the photo shows: never invent a colour, fabric or work that is not there.',
  'No emojis, no quotes, no prices, no sizes, no other brand names, no words like "beautiful", "best", "new" or "sale".',
].join(' ');

const NAME_SCHEMA = {
  type: 'object',
  properties: {
    name: { type: 'string', description: 'The product name, 3-6 words.' },
  },
  required: ['name'],
  additionalProperties: false,
} as const;

function cleanName(raw: string): string {
  return raw
    .replace(/["“”'‘’`*_#]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
}

export async function suggestName(input: NamingInput): Promise<string> {
  const anthropic = getClient();
  const facts = [
    `Garment: ${CATEGORY_LABEL[input.category]}`,
    `Fabric: ${input.fabric}`,
    `Colour: ${input.colour}`,
    `Work / embellishment: ${input.work}`,
    `Pieces included: ${input.pieces}`,
    `Occasion: ${input.occasion}`,
    input.notes ? `Owner's notes: ${input.notes}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const image = trustedImageUrl(input.imageUrl);
  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  if (image) content.push({ type: 'image', source: { type: 'url', url: image } });
  content.push({ type: 'text', text: `${image ? 'Photo of the piece is attached.\n' : ''}${facts}\n\nWrite the product name.` });

  let response: Anthropic.Beta.BetaMessage;
  try {
    response = await anthropic.beta.messages.create({
      model: MODEL,
      max_tokens: 2000,
      system: SYSTEM,
      output_config: { effort: 'low', format: { type: 'json_schema', schema: NAME_SCHEMA } },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      messages: [{ role: 'user', content }],
    });
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
      throw new StudioError(502, 'provider_error', 'The Claude API key is invalid. Update ANTHROPIC_API_KEY on the server.');
    }
    if (err instanceof Anthropic.RateLimitError) {
      throw new StudioError(429, 'rate_limited', 'AI naming is busy right now. Try again in a minute or type a name.');
    }
    if (err instanceof Anthropic.APIError) {
      // eslint-disable-next-line no-console
      console.error(`[naming] Claude API error ${err.status}: ${err.message.slice(0, 200)}`);
      throw new StudioError(502, 'provider_error', 'Could not write a name right now. Type one instead.');
    }
    // eslint-disable-next-line no-console
    console.error('[naming] request failed:', err instanceof Error ? err.message : String(err));
    throw new StudioError(502, 'provider_error', 'Could not reach the AI. Type a name instead.');
  }

  if (response.stop_reason === 'refusal') {
    throw new StudioError(502, 'provider_error', 'The AI could not name this piece. Type a name instead.');
  }
  const text = response.content.find((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')?.text ?? '';
  let name = '';
  try {
    const parsed = JSON.parse(text) as { name?: unknown };
    if (typeof parsed.name === 'string') name = cleanName(parsed.name);
  } catch {
    name = cleanName(text.split('\n')[0] ?? '');
  }
  if (name.length < 3) {
    throw new StudioError(502, 'provider_error', 'The AI returned an empty name. Try again or type one.');
  }
  return name;
}

// ---------------------------------------------------------------------------
// Colour detection: reads the garment's true colour from the owner's original
// photo and names it the way a couture catalogue would ("Oxblood Maroon").
// ---------------------------------------------------------------------------

const COLOUR_SYSTEM = [
  'You are the colour specialist for Numera, an upscale women\'s ethnic-wear boutique in Delhi (Pakistani suits, gharara, sharara, Patiala, palazzo and churidar suits, kameez, frocks, tops, lehengas and abayas).',
  'Look at the photo and identify the TRUE colour of the garment itself, as a customer would see it in person.',
  'Accuracy comes first: ignore the background, the hanger, mannequin or model\'s skin and hair, and correct for warm/yellow indoor light, shadows and phone white balance.',
  'Name the main colour first. Add one accent colour only if it is clearly prominent (large embroidery, border or a second fabric), joined with "&" or "with".',
  'Then make it sound expensive: pair each true colour word with a refined descriptor a luxury label would use, e.g. "Oxblood Maroon", "Champagne Gold", "Midnight Navy", "Dusty Rose Pink", "Bottle Green", "Ivory & Antique Gold", "Mauve with Silver".',
  'The plain colour word (maroon, pink, green, navy, black, ivory, gold, etc.) MUST stay in the name, so it is never misleading. Never name a colour that is not in the photo.',
  '2 to 6 words, under 40 characters, Title Case, no emojis or quotes.',
].join(' ');

const COLOUR_SCHEMA = {
  type: 'object',
  properties: {
    colour: { type: 'string', description: 'Luxe but accurate colour name, e.g. "Oxblood Maroon" or "Ivory & Antique Gold".' },
    base: { type: 'string', description: 'The plain colour family of the main colour, e.g. "maroon", "pink", "black".' },
  },
  required: ['colour', 'base'],
  additionalProperties: false,
} as const;

export async function detectColour(
  photos: { data: string; mediaType: 'image/jpeg' | 'image/png' | 'image/webp' }[],
  category: StudioCategory,
): Promise<{ colour: string; base: string }> {
  const anthropic = getClient();
  let response: Anthropic.Beta.BetaMessage;
  try {
    response = await anthropic.beta.messages.create({
      model: MODEL,
      max_tokens: 3000,
      system: COLOUR_SYSTEM,
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: COLOUR_SCHEMA } },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      messages: [
        {
          role: 'user',
          content: [
            ...photos.map((p) => ({ type: 'image' as const, source: { type: 'base64' as const, media_type: p.mediaType, data: p.data } })),
            {
              type: 'text',
              text:
                photos.length > 1
                  ? `These ${photos.length} photos are the owner's own photos of ONE ${CATEGORY_LABEL[category]} from different angles. Lighting may differ between them; judge the true colour across all of them. What colour is the garment?`
                  : `This is the owner's own photo of a ${CATEGORY_LABEL[category]}. What colour is the garment?`,
            },
          ],
        },
      ],
    });
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
      throw new StudioError(502, 'provider_error', 'The Claude API key is invalid. Update ANTHROPIC_API_KEY on the server.');
    }
    if (err instanceof Anthropic.RateLimitError) {
      throw new StudioError(429, 'rate_limited', 'AI colour detection is busy. Type the colour or try again in a minute.');
    }
    // eslint-disable-next-line no-console
    console.error('[colour] request failed:', err instanceof Error ? err.message.slice(0, 200) : String(err));
    throw new StudioError(502, 'provider_error', 'Could not detect the colour right now. Type it instead.');
  }

  if (response.stop_reason === 'refusal') {
    throw new StudioError(502, 'provider_error', 'The AI could not read the colour. Type it instead.');
  }
  const text = response.content.find((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')?.text ?? '';
  let colour = '';
  let base = '';
  try {
    const parsed = JSON.parse(text) as { colour?: unknown; base?: unknown };
    if (typeof parsed.colour === 'string') colour = cleanName(parsed.colour).slice(0, 48);
    if (typeof parsed.base === 'string') base = cleanName(parsed.base).toLowerCase().slice(0, 24);
  } catch {
    /* fall through */
  }
  if (colour.length < 3) {
    throw new StudioError(502, 'provider_error', 'The AI could not read the colour. Type it instead.');
  }
  return { colour, base };
}

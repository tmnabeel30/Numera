import { CATEGORY_KEYS } from '../types';
import { env } from '../env';
import { uploadImage } from './storageService';
import { getCloudflareJob, isCloudflareConfigured, isCloudflareJobId, startCloudflareGenerations } from './cloudflareStudio';

/**
 * Numera Studio — turns a rough phone photo of one of the shop's garments into a
 * professional catalogue photo of the SAME garment on a NEW AI-generated model,
 * using the ElevenLabs Image API (https://api.elevenlabs.io/v1/flows/image).
 *
 * ElevenLabs result URLs expire after ~1 hour, so completed images are downloaded
 * and re-stored in Supabase Storage; the client only ever sees the permanent URL.
 */

export const STUDIO_CATEGORIES = CATEGORY_KEYS;
export const STUDIO_SCENES = ['studio', 'haveli', 'eid'] as const;
export type StudioCategory = (typeof STUDIO_CATEGORIES)[number];
export type StudioScene = (typeof STUDIO_SCENES)[number];

export type StudioErrorCode = 'bad_request' | 'not_configured' | 'plan_required' | 'rate_limited' | 'provider_error';

/** Errors that map 1:1 onto the API contract's {"error", "code"} JSON shape. */
export class StudioError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: StudioErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'StudioError';
  }
}

export interface StudioJob {
  id: string;
  status: 'pending' | 'generating' | 'completed' | 'failed';
  image_url?: string;
  error?: string;
}

const API_BASE = 'https://api.elevenlabs.io/v1/flows/image';
const MODEL_ID = 'gemini-3-pro-image';
const START_TIMEOUT_MS = 60_000; // body carries a base64 photo of up to ~11 MB
const STATUS_TIMEOUT_MS = 20_000;
const DOWNLOAD_TIMEOUT_MS = 60_000;
const MAX_RESULT_BYTES = 30 * 1024 * 1024;
const COMPLETED_CACHE_MAX = 500;

/** Generation ids are put into a URL path — only allow a conservative charset. */
export const JOB_ID_PATTERN = /^[A-Za-z0-9_-]{4,128}$/;

export function isStudioConfigured(): boolean {
  return isCloudflareConfigured() || env.elevenLabsApiKey.length > 0;
}

function apiKey(): string {
  if (!isStudioConfigured()) {
    throw new StudioError(503, 'not_configured', 'Numera Studio is not set up yet: add CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_AI_TOKEN (free) or ELEVENLABS_API_KEY on the server.');
  }
  return env.elevenLabsApiKey;
}

// ---------------------------------------------------------------- prompt ----

const GARMENT_WORDING: Record<StudioCategory, { name: string; parts: string; styling: string }> = {
  lehenga: {
    name: 'a lehenga',
    parts:
      'the lehenga set: the flared lehenga skirt, the choli (blouse) and the dupatta (if one is shown), exactly as they appear in the reference',
    styling:
      'She wears the lehenga with the dupatta draped gracefully as it would be at a wedding or festive occasion; the full flare and hemline of the skirt are visible. Minimal, tasteful jewellery that does not compete with the embroidery.',
  },
  suit: {
    name: 'a Pakistani suit (salwar kameez)',
    parts:
      'the suit: the kameez (tunic), the bottoms (salwar, trousers, sharara or gharara as shown) and the dupatta (if one is shown), exactly as they appear in the reference',
    styling:
      'She wears the suit in a modest, elegant way, with the dupatta draped over the shoulders or arm as is traditional; the full length of the kameez and the bottoms are visible. Minimal, tasteful jewellery.',
  },
  abaya: {
    name: 'an abaya',
    parts: 'the abaya, exactly as it appears in the reference, including any embellishment, cuffs, belt or overlay layers',
    styling:
      'She wears the abaya with a matching hijab that fully covers her hair and neck, in a colour that complements the abaya. Modest, graceful pose; no jewellery that draws attention away from the garment.',
  },
  gharara: {
    name: "a gharara suit",
    parts:
      "the gharara suit: the kameez (tunic), the wide flared gharara bottoms gathered at the knee, and the dupatta (if one is shown), exactly as they appear in the reference",
    styling:
      "She wears it in a modest, elegant way, with the dupatta (if shown) draped over the shoulders or arm as is traditional; the full length of the kameez and the bottoms are visible. Minimal, tasteful jewellery. The full flare of the gharara is visible.",
  },
  sharara: {
    name: "a sharara suit",
    parts:
      "the sharara suit: the kameez (tunic), the wide flared sharara trousers that flare out from the hips down to the floor, and the dupatta (if one is shown), exactly as they appear in the reference",
    styling:
      "She wears it in a modest, elegant way, with the dupatta (if shown) draped over the shoulders or arm as is traditional; the full length of the kameez and the bottoms are visible. Minimal, tasteful jewellery. The full flare of the sharara down to the floor is visible.",
  },
  patiala: {
    name: "a Patiala suit",
    parts:
      "the Patiala suit: the kameez (tunic), the heavily pleated Patiala salwar and the dupatta (if one is shown), exactly as they appear in the reference",
    styling:
      "She wears it in a modest, elegant way, with the dupatta (if shown) draped over the shoulders or arm as is traditional; the full length of the kameez and the bottoms are visible. Minimal, tasteful jewellery. The pleats of the Patiala salwar are clearly visible.",
  },
  palazzo: {
    name: "a palazzo suit",
    parts:
      "the palazzo suit: the kameez (tunic), the wide straight palazzo trousers and the dupatta (if one is shown), exactly as they appear in the reference",
    styling:
      "She wears it in a modest, elegant way, with the dupatta (if shown) draped over the shoulders or arm as is traditional; the full length of the kameez and the bottoms are visible. Minimal, tasteful jewellery.",
  },
  churidar: {
    name: "a churidar suit",
    parts:
      "the churidar suit: the kameez or anarkali, the fitted churidar bottoms gathered at the ankle and the dupatta (if one is shown), exactly as they appear in the reference",
    styling:
      "She wears it in a modest, elegant way, with the dupatta (if shown) draped over the shoulders or arm as is traditional; the full length of the kameez and the bottoms are visible. Minimal, tasteful jewellery.",
  },
  kameez: {
    name: "a kameez (long tunic)",
    parts:
      "the kameez exactly as it appears in the reference, including its neckline, sleeves, length, slits and embroidery",
    styling:
      "She wears the kameez with simple, plain matching bottoms that do not draw attention, so the kameez is the focus; its full length is visible. Minimal, tasteful jewellery.",
  },
  frock: {
    name: "a frock / anarkali-style dress",
    parts:
      "the frock exactly as it appears in the reference, including its flare, length, neckline, sleeves, panels and embroidery (and the bottoms and dupatta if shown)",
    styling:
      "She wears the frock in a modest, elegant way; the full flare and hemline are visible. Minimal, tasteful jewellery.",
  },
  top: {
    name: "a women's ethnic top / short kurti",
    parts:
      "the top exactly as it appears in the reference, including its neckline, sleeves, length and any print or embroidery",
    styling:
      "She wears the top with simple, plain bottoms that do not draw attention, so the top is the focus. Modest, elegant styling, minimal jewellery.",
  },
};

const SCENE_WORDING: Record<StudioScene, string> = {
  studio:
    'Setting: a seamless warm ivory studio backdrop (colour close to #faf7f0) with soft, even, diffused lighting and a gentle natural shadow on the floor.',
  haveli:
    'Setting: a softly lit ivory haveli courtyard with carved arches and pillars, gently out of focus behind the model, warm natural daylight.',
  eid:
    'Setting: a warm Eid evening scene with glowing brass lanterns and soft golden fairy lights, gently out of focus behind the model; the garment itself stays well lit and true to colour.',
};

/** Builds the image prompt. Exported so it can be sanity-checked in isolation. */
export function buildStudioPrompt(category: StudioCategory, scene: StudioScene = 'studio', photoCount = 1): string {
  const g = GARMENT_WORDING[category];
  const many = photoCount > 1;
  return [
    `Create a professional e-commerce catalogue photograph for Numera, a women's ethnic-wear boutique in Delhi, India, showing ${g.name}.`,
    many
      ? `The ${photoCount} attached reference images are rough phone photos of ONE AND THE SAME real garment, taken from different angles or as close-ups (front, back, sleeves, embroidery detail, dupatta). Combine what they show into a single garment: use the wide shots for overall shape and length, and the close-ups for exact embroidery, print and border detail. Reproduce ${g.parts}.`
      : `The attached reference image is a rough phone photo of the real garment (it may be on a hanger, on a mannequin, laid flat, or worn by a person). Reproduce ${g.parts}.`,
    'The garment must be IDENTICAL to the reference: same colours and shades, same fabric and sheen, same embroidery, prints, motifs, borders, lace and embellishment placement, same neckline, sleeve style and length, same garment length and silhouette, and same dupatta (if present). Do not redesign, restyle, simplify, add or remove any part of the garment; do not invent pieces that are not in the reference.',
    'PATTERN FIDELITY matters most: the print, embroidery and motifs must be copied exactly, with the same motif shapes, the same size and spacing of the repeat, the same direction and the same colours, in the same places on the garment (yoke, sleeves, hem, border, dupatta edge). Never replace the print with a different, simpler or generic pattern, never add a print to a plain area, and keep plain areas plain.',
    `Dress the garment on a NEW, AI-generated adult South Asian female model (mid-twenties to mid-thirties), modest and elegant, with a natural, confident, graceful pose and a soft, pleasant expression. ${g.styling}`,
    'IMPORTANT: Do NOT copy the face, identity, body, skin, hair or any distinguishing features of any person who appears in the reference photo. Use the reference ONLY for the garment. The model must be a completely different, fictional person.',
    'Ignore everything in the reference that is not the garment: hangers, mannequins, clothes pegs, tags, hands and room clutter.',
    'COLOUR must match the reference: every part of the garment keeps exactly the hue, depth and brightness it has in the reference photo. Do not correct, warm up, cool down, brighten or enrich the garment colours, and do not let the light of the setting (sunlight, lanterns, fairy lights) tint the garment; light it with soft neutral light.',
    'Framing: vertical full-length or three-quarter shot that shows the WHOLE garment from neckline to hem, centred, with a little space around the model; nothing important cropped.',
    SCENE_WORDING[scene],
    'Style: photorealistic high-end fashion e-commerce photography, sharp focus on fabric texture and embroidery detail, garment colours exactly as in the reference photo, flattering soft light, 85mm lens look, shallow depth of field on the background only.',
    'A single photograph of a single model. No text, no logos, no watermarks, no borders, no collage or split panels.',
  ].join('\n\n');
}

// -------------------------------------------------------------- provider ----

/** Pulls a human-readable message out of an ElevenLabs error body, if any. */
function providerMessage(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null;
  const detail = (body as Record<string, unknown>).detail ?? body;
  let msg: unknown = null;
  if (typeof detail === 'string') msg = detail;
  else if (Array.isArray(detail)) msg = (detail[0] as Record<string, unknown> | undefined)?.msg;
  else if (detail && typeof detail === 'object') {
    const d = detail as Record<string, unknown>;
    msg = d.message ?? d.status;
  }
  return typeof msg === 'string' && msg.trim() ? msg.trim().slice(0, 300) : null;
}

async function readJson(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

/** ElevenLabs puts a machine-readable code in detail.status (e.g. "quota_exceeded"). */
function providerCode(body: unknown): string {
  if (!body || typeof body !== 'object') return '';
  const detail = (body as Record<string, unknown>).detail;
  if (detail && typeof detail === 'object' && !Array.isArray(detail)) {
    const s = (detail as Record<string, unknown>).status ?? (detail as Record<string, unknown>).code;
    if (typeof s === 'string') return s.toLowerCase();
  }
  return '';
}

const PLAN_CODES = new Set(['paid_plan_required', 'payment_required', 'subscription_required', 'plan_required']);
const LIMIT_CODES = new Set([
  'quota_exceeded',
  'too_many_concurrent_requests',
  'system_busy',
  'rate_limit_exceeded',
  'rate_limited',
  'insufficient_credits',
]);

function errorFromProvider(status: number, body: unknown, context: 'start' | 'poll'): StudioError {
  const detail = providerMessage(body);
  const code = providerCode(body);
  if (status === 402 || PLAN_CODES.has(code)) {
    // The jobs contract has no 402, so a plan problem while polling is a provider_error.
    return new StudioError(
      context === 'start' ? 402 : 502,
      context === 'start' ? 'plan_required' : 'provider_error',
      'The ElevenLabs Image API needs a Pro plan (or higher). Upgrade the ElevenLabs subscription and try again.',
    );
  }
  // ElevenLabs reports quota / concurrency limits with 401 or 429 and a detail.status
  // code; that is not a bad key, so check it first.
  if ((status === 429 || LIMIT_CODES.has(code)) && context === 'start') {
    return new StudioError(429, 'rate_limited', 'ElevenLabs is busy or the usage limit was reached. Please try again in a minute.');
  }
  if (status === 401 || status === 403) {
    return new StudioError(
      502,
      'provider_error',
      'The ElevenLabs API key is invalid or lacks the "Image & Video" permission. Update ELEVENLABS_API_KEY on the server.',
    );
  }
  return new StudioError(
    502,
    'provider_error',
    `ElevenLabs could not ${context === 'start' ? 'start the generation' : 'report the generation status'} (HTTP ${status})${detail ? `: ${detail}` : '.'}`,
  );
}

function networkError(err: unknown, what: string): StudioError {
  const name = err instanceof Error ? err.name : '';
  const timedOut = name === 'TimeoutError' || name === 'AbortError';
  // eslint-disable-next-line no-console
  console.error(`[studio] ${what} failed:`, timedOut ? 'timeout' : err instanceof Error ? err.message : String(err));
  return new StudioError(502, 'provider_error', timedOut ? `${what} timed out. Please try again.` : `${what} failed. Please try again.`);
}

/** Starts ONE image generation and returns its ElevenLabs generation id. */
async function startOne(requestBody: string): Promise<string> {
  const key = apiKey();
  let res: Response;
  try {
    res = await fetch(API_BASE, {
      method: 'POST',
      headers: { 'xi-api-key': key, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: requestBody,
      signal: AbortSignal.timeout(START_TIMEOUT_MS),
    });
  } catch (err) {
    throw networkError(err, 'Contacting ElevenLabs');
  }

  const body = await readJson(res);
  if (!res.ok) throw errorFromProvider(res.status, body, 'start');

  const id = body && typeof body === 'object' ? (body as Record<string, unknown>).id : undefined;
  if (typeof id !== 'string' || !JOB_ID_PATTERN.test(id)) {
    throw new StudioError(502, 'provider_error', 'ElevenLabs returned an unexpected response (no generation id).');
  }
  return id;
}

/**
 * Starts `variants` generations of the same photo (one request = one image).
 * Partial success returns the jobs that started; if none started, the most
 * informative error is thrown (plan > key/permission > rate limit > other).
 */
export async function startGenerations(
  photos: { buffer: Buffer; mimeType: string }[],
  category: StudioCategory,
  scene: StudioScene,
  variants: number,
): Promise<{ id: string }[]> {
  const count = Math.min(Math.max(Math.trunc(variants) || 1, 1), 3);
  // Free Cloudflare Workers AI takes precedence when it is configured.
  if (isCloudflareConfigured()) {
    return startCloudflareGenerations(photos.map((p) => p.buffer), buildStudioPrompt(category, scene, photos.length), count);
  }
  apiKey(); // fail fast with not_configured
  // One request = one image; the body is identical for every variant, so encode the
  // photo (base64 is ~1.33x the upload) and serialise the JSON exactly once.
  const requestBody = JSON.stringify({
    model_id: MODEL_ID,
    prompt: buildStudioPrompt(category, scene, photos.length),
    aspect_ratio: '3:4',
    resolution: '2K',
    images: photos.map((p) => ({ type: 'inline_base64', content_base64: p.buffer.toString('base64'), mime_type: p.mimeType })),
  });
  const results = await Promise.allSettled(Array.from({ length: count }, () => startOne(requestBody)));

  const jobs = results.flatMap((r) => (r.status === 'fulfilled' ? [{ id: r.value }] : []));
  if (jobs.length > 0) return jobs;

  const errors = results.map((r) =>
    r.status === 'rejected' && r.reason instanceof StudioError
      ? r.reason
      : new StudioError(502, 'provider_error', 'ElevenLabs could not start the generation.'),
  );
  const rank = (e: StudioError) => (e.code === 'plan_required' ? 0 : e.code === 'provider_error' && /API key/.test(e.message) ? 1 : e.code === 'rate_limited' ? 2 : 3);
  errors.sort((a, b) => rank(a) - rank(b));
  throw errors[0];
}

interface ProviderStatus {
  status?: string;
  content_url?: string;
  content_mime_type?: string;
  failure_reason?: string;
  error_message?: string;
}

async function fetchProviderStatus(id: string): Promise<ProviderStatus> {
  const key = apiKey();
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/${encodeURIComponent(id)}`, {
      headers: { 'xi-api-key': key, Accept: 'application/json' },
      signal: AbortSignal.timeout(STATUS_TIMEOUT_MS),
    });
  } catch (err) {
    throw networkError(err, 'Checking the generation');
  }
  const body = await readJson(res);
  if (res.status === 404) throw new StudioError(400, 'bad_request', 'Unknown generation id.');
  if (!res.ok) throw errorFromProvider(res.status, body, 'poll');
  return (body && typeof body === 'object' ? body : {}) as ProviderStatus;
}

/** Downloads the (expiring) ElevenLabs result and re-stores it permanently. */
async function persistResult(contentUrl: string, declaredMime: string | undefined): Promise<string> {
  let url: URL;
  try {
    url = new URL(contentUrl);
  } catch {
    throw new StudioError(502, 'provider_error', 'ElevenLabs returned an invalid image URL.');
  }
  if (url.protocol !== 'https:') throw new StudioError(502, 'provider_error', 'ElevenLabs returned an invalid image URL.');

  let res: Response;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) });
  } catch (err) {
    throw networkError(err, 'Downloading the generated image');
  }
  if (!res.ok) {
    throw new StudioError(502, 'provider_error', `Could not download the generated image (HTTP ${res.status}).`);
  }

  const declaredLength = Number(res.headers.get('content-length') ?? '0');
  if (declaredLength > MAX_RESULT_BYTES) {
    await res.body?.cancel().catch(() => undefined);
    throw new StudioError(502, 'provider_error', 'The generated image was empty or too large.');
  }

  const headerMime = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
  const mime = [declaredMime?.toLowerCase(), headerMime].find((m) => m && m.startsWith('image/')) ?? 'image/png';

  let buffer: Buffer;
  try {
    buffer = Buffer.from(await res.arrayBuffer());
  } catch (err) {
    throw networkError(err, 'Downloading the generated image');
  }
  if (buffer.length === 0 || buffer.length > MAX_RESULT_BYTES) {
    throw new StudioError(502, 'provider_error', 'The generated image was empty or too large.');
  }

  try {
    return await uploadImage(buffer, mime);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[studio] storing generated image failed:', err instanceof Error ? err.message : String(err));
    throw new StudioError(502, 'provider_error', 'The image was generated but could not be saved. Please check again.');
  }
}

// Completed id -> permanent Supabase URL, and in-flight persistence so two
// concurrent polls of the same job never upload the image twice.
const completed = new Map<string, string>();
const persisting = new Map<string, Promise<string>>();

function remember(id: string, imageUrl: string): void {
  completed.set(id, imageUrl);
  if (completed.size > COMPLETED_CACHE_MAX) {
    const oldest = completed.keys().next().value;
    if (oldest !== undefined) completed.delete(oldest);
  }
}

/** Current state of a generation, in the contract's shape. Never exposes content_url. */
export async function getJob(id: string): Promise<StudioJob> {
  if (!JOB_ID_PATTERN.test(id)) throw new StudioError(400, 'bad_request', 'Invalid job id.');
  if (isCloudflareJobId(id)) return getCloudflareJob(id);
  apiKey(); // not_configured before anything else

  const cached = completed.get(id);
  if (cached) return { id, status: 'completed', image_url: cached };

  const inFlight = persisting.get(id);
  if (inFlight) return { id, status: 'completed', image_url: await inFlight };

  const p = await fetchProviderStatus(id);
  switch (p.status) {
    case 'completed': {
      if (!p.content_url) throw new StudioError(502, 'provider_error', 'ElevenLabs reported completion without an image.');
      // A concurrent poll may have started (or even finished) persisting while we
      // awaited the status.
      const done = completed.get(id);
      if (done) return { id, status: 'completed', image_url: done };
      let job = persisting.get(id);
      if (!job) {
        job = persistResult(p.content_url, p.content_mime_type)
          .then((imageUrl) => {
            remember(id, imageUrl);
            return imageUrl;
          })
          .finally(() => persisting.delete(id));
        persisting.set(id, job);
      }
      return { id, status: 'completed', image_url: await job };
    }
    case 'failed':
    case 'cancelled':
    case 'canceled':
    case 'error':
    case 'expired': {
      const raw = [p.error_message, p.failure_reason].find((v) => typeof v === 'string' && v.trim() !== '');
      const reason = typeof raw === 'string' ? raw.trim().slice(0, 300) : '';
      return { id, status: 'failed', error: reason || 'The image could not be generated. Try a clearer photo.' };
    }
    case 'generating':
    case 'processing':
    case 'in_progress':
    case 'running':
      return { id, status: 'generating' };
    case 'pending':
    case 'queued':
    case 'created':
      return { id, status: 'pending' };
    default:
      // A missing/unknown status must not look "pending" forever to a polling client.
      throw new StudioError(502, 'provider_error', 'ElevenLabs returned an unexpected generation status.');
  }
}

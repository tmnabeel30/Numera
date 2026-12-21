import { randomBytes } from 'node:crypto';
import sharp from 'sharp';
import { env } from '../env';
import { uploadImage } from './storageService';
import { StudioError, type StudioJob } from './studioService';

/**
 * Cloudflare Workers AI provider for Numera Studio (free tier: 10,000 Neurons/day,
 * roughly 80 FLUX.2 Klein 4B images). Cloudflare answers synchronously, so each
 * variant runs in the background under a local job id ("cf_…") that the app polls
 * exactly like an ElevenLabs generation id.
 */

const RUN_TIMEOUT_MS = 120_000;
const MAX_REFERENCE_SIDE = 512; // FLUX.2 reference images: at most 512x512
export const MAX_REFERENCES = 4; // FLUX.2 takes up to 4 reference images
const OUTPUT_WIDTH = 768; // 3:4 portrait, matches the catalogue cards
const OUTPUT_HEIGHT = 1024;
const JOBS_MAX = 500;

export function isCloudflareConfigured(): boolean {
  return env.cloudflareAccountId.length > 0 && env.cloudflareAiToken.length > 0;
}

export function isCloudflareJobId(id: string): boolean {
  return id.startsWith('cf_');
}

interface LocalJob {
  status: 'generating' | 'completed' | 'failed';
  image_url?: string;
  error?: string;
}

const jobs = new Map<string, LocalJob>();

function setJob(id: string, job: LocalJob): void {
  jobs.set(id, job);
  if (jobs.size > JOBS_MAX) {
    const oldest = jobs.keys().next().value;
    if (oldest !== undefined) jobs.delete(oldest);
  }
}

/** Shrinks the phone photo to fit FLUX.2's reference limit (and strips EXIF, auto-rotates). */
async function prepareReference(image: Buffer): Promise<Buffer> {
  try {
    return await sharp(image)
      .rotate()
      .resize(MAX_REFERENCE_SIDE, MAX_REFERENCE_SIDE, { fit: 'inside', withoutEnlargement: true })
      // Light sharpening keeps fine prints and zari lines crisp after the big downscale.
      .sharpen({ sigma: 0.6 })
      .jpeg({ quality: 92 })
      .toBuffer();
  } catch {
    throw new StudioError(400, 'bad_request', 'The photo could not be read. Please try another photo.');
  }
}

/**
 * Zoomed detail areas of a wide garment photo, as fractions of the (rotated) photo:
 * the bodice / neckline, the main body of the print, and the hem or border.
 * At 512px a full-length photo leaves a print only ~150px wide, which is where the
 * model starts inventing a different pattern; these crops show it 2–3x larger.
 */
const DETAIL_AREAS = [
  { left: 0.2, top: 0.12, width: 0.6, height: 0.4 }, // neckline, yoke and bodice embroidery
  { left: 0.15, top: 0.58, width: 0.7, height: 0.4 }, // hem, border and lower print
  { left: 0.2, top: 0.35, width: 0.6, height: 0.35 }, // middle of the print
];
/** A crop is only worth a slot if it holds clearly more detail than the full 512px reference. */
const MIN_DETAIL_GAIN = 1.5;

/** One zoomed crop of `image`, or null when the photo is too small for it to add detail. */
export async function detailCrop(image: Buffer, area: (typeof DETAIL_AREAS)[number]): Promise<Buffer | null> {
  try {
    const rotated = await sharp(image).rotate().toBuffer({ resolveWithObject: true });
    const { width: w, height: h } = rotated.info;
    const region = {
      left: Math.round(w * area.left),
      top: Math.round(h * area.top),
      width: Math.round(w * area.width),
      height: Math.round(h * area.height),
    };
    // How much larger the crop appears than the same area inside the full reference.
    const fullScale = Math.min(1, MAX_REFERENCE_SIDE / Math.max(w, h));
    const cropScale = Math.min(1, MAX_REFERENCE_SIDE / Math.max(region.width, region.height));
    if (cropScale / fullScale < MIN_DETAIL_GAIN) return null;
    return await sharp(rotated.data)
      .extract(region)
      .resize(MAX_REFERENCE_SIDE, MAX_REFERENCE_SIDE, { fit: 'inside', withoutEnlargement: true })
      .sharpen({ sigma: 0.6 })
      .jpeg({ quality: 92 })
      .toBuffer();
  } catch {
    return null; // a crop is a bonus; the full photo still goes
  }
}

/**
 * The owner's photos first, then zoomed detail crops of the wide photos in the
 * spare reference slots (FLUX.2 takes up to 4). Returns how many crops were added.
 */
export async function buildReferences(images: Buffer[]): Promise<{ references: Buffer[]; crops: number }> {
  const photos = images.slice(0, MAX_REFERENCES);
  const references = await Promise.all(photos.map(prepareReference));
  let crops = 0;
  // Crops come from the first photo (usually the full front), then the next ones.
  outer: for (const photo of photos) {
    for (const area of DETAIL_AREAS) {
      if (references.length >= MAX_REFERENCES) break outer;
      const crop = await detailCrop(photo, area);
      if (crop) {
        references.push(crop);
        crops++;
      }
    }
  }
  return { references, crops };
}

function detailNote(photoCount: number, crops: number): string {
  if (crops === 0) return '';
  const which = photoCount === 1 ? 'the first reference photo' : 'the owner\'s photos';
  return `\n\nThe last ${crops} reference image${crops > 1 ? 's are' : ' is an'} automatic zoomed-in crop${crops > 1 ? 's' : ''} of ${which}, added only so the print, embroidery, motifs and borders can be seen clearly. They show parts of the SAME garment, not extra garments or extra pieces. Copy the pattern in them exactly: same motif shapes, scale, spacing, direction and colours, in the same places on the garment.`;
}

function cloudflareMessage(body: unknown): string {
  if (!body || typeof body !== 'object') return '';
  const errors = (body as Record<string, unknown>).errors;
  if (Array.isArray(errors) && errors.length > 0) {
    const first = errors[0] as Record<string, unknown>;
    const msg = typeof first.message === 'string' ? first.message : '';
    return msg.trim().slice(0, 300);
  }
  return '';
}

/** Runs one generation on Cloudflare and returns the PNG/JPEG bytes. */
async function runOnce(references: Buffer[], prompt: string, seed: number): Promise<{ bytes: Buffer; mime: string }> {
  const url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(env.cloudflareAccountId)}/ai/run/${env.cloudflareImageModel}`;
  const form = new FormData();
  form.append('prompt', prompt);
  references.forEach((ref, i) => {
    form.append(`input_image_${i}`, new Blob([new Uint8Array(ref)], { type: 'image/jpeg' }), `reference-${i}.jpg`);
  });
  form.append('width', String(OUTPUT_WIDTH));
  form.append('height', String(OUTPUT_HEIGHT));
  form.append('seed', String(seed));

  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.cloudflareAiToken}` },
      body: form,
      signal: AbortSignal.timeout(RUN_TIMEOUT_MS),
    });
  } catch (err) {
    const timedOut = err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
    // eslint-disable-next-line no-console
    console.error('[studio:cloudflare] request failed:', timedOut ? 'timeout' : err instanceof Error ? err.message : String(err));
    throw new StudioError(502, 'provider_error', timedOut ? 'The image took too long. Please try again.' : 'Could not reach Cloudflare. Please try again.');
  }

  const contentType = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
  if (res.ok && contentType.startsWith('image/')) {
    return { bytes: Buffer.from(await res.arrayBuffer()), mime: contentType };
  }

  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    /* not JSON */
  }
  const message = cloudflareMessage(body);

  if (!res.ok) {
    // eslint-disable-next-line no-console
    console.error(`[studio:cloudflare] HTTP ${res.status}: ${message || '(no message)'}`);
    if (res.status === 429 || /neuron|daily|allocation|quota|limit/i.test(message)) {
      throw new StudioError(
        429,
        'rate_limited',
        "Today's free AI photo limit is used up. It resets every day at 5:30 AM India time. You can still publish the original photo.",
      );
    }
    if (res.status === 401 || res.status === 403) {
      throw new StudioError(502, 'provider_error', 'The Cloudflare API token is invalid or lacks Workers AI permission. Update CLOUDFLARE_AI_TOKEN on the server.');
    }
    throw new StudioError(502, 'provider_error', `Cloudflare could not generate the image (HTTP ${res.status})${message ? `: ${message}` : '.'}`);
  }

  const result = body && typeof body === 'object' ? (body as Record<string, unknown>).result : undefined;
  const b64 = result && typeof result === 'object' ? (result as Record<string, unknown>).image : undefined;
  if (typeof b64 !== 'string' || b64.length < 100) {
    throw new StudioError(502, 'provider_error', 'Cloudflare returned no image.');
  }
  const bytes = Buffer.from(b64, 'base64');
  const mime = bytes[0] === 0xff && bytes[1] === 0xd8 ? 'image/jpeg' : bytes[0] === 0x52 && bytes[1] === 0x49 ? 'image/webp' : 'image/png';
  return { bytes, mime };
}

/**
 * Starts `count` variants. The first variant runs before returning, so a wrong token,
 * an exhausted daily quota or an unreadable photo comes back to the app as a clear
 * error instead of a job that silently fails; any further variants run in the background.
 */
export async function startCloudflareGenerations(images: Buffer[], basePrompt: string, count: number): Promise<{ id: string }[]> {
  const { references, crops } = await buildReferences(images);
  const prompt = basePrompt + detailNote(Math.min(images.length, MAX_REFERENCES), crops);
  const ids = Array.from({ length: count }, () => `cf_${randomBytes(12).toString('hex')}`);

  const runVariant = async (id: string, index: number): Promise<void> => {
    setJob(id, { status: 'generating' });
    const { bytes, mime } = await runOnce(references, prompt, (Date.now() + index * 7919) % 2_147_483_647);
    let imageUrl: string;
    try {
      imageUrl = await uploadImage(bytes, mime);
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error('[studio:cloudflare] storing image failed:', err instanceof Error ? err.message : String(err));
      throw new StudioError(502, 'provider_error', 'The image was generated but could not be saved. Please try again.');
    }
    setJob(id, { status: 'completed', image_url: imageUrl });
  };

  const fail = (id: string, err: unknown) =>
    setJob(id, { status: 'failed', error: err instanceof StudioError ? err.message : 'The image could not be generated. Try a clearer photo.' });

  // Variants 2..n in the background (they keep the free instance awake while the app polls).
  ids.slice(1).forEach((id, i) => {
    setJob(id, { status: 'generating' });
    runVariant(id, i + 1).catch((err) => fail(id, err));
  });

  try {
    await runVariant(ids[0], 0);
  } catch (err) {
    fail(ids[0], err);
    // Nothing usable yet and the first attempt failed: report it directly.
    ids.slice(1).forEach((id) => jobs.delete(id));
    throw err instanceof StudioError ? err : new StudioError(502, 'provider_error', 'The image could not be generated.');
  }
  return ids.map((id) => ({ id }));
}

export function getCloudflareJob(id: string): StudioJob {
  const job = jobs.get(id);
  if (!job) {
    return { id, status: 'failed', error: 'This photo job was lost (the server restarted). Please generate again.' };
  }
  return { id, ...job };
}

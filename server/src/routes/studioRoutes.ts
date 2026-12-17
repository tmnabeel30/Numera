import { Router, Request, Response, NextFunction } from 'express';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { requireOwner, AuthedRequest } from '../middleware/requireOwner';
import {
  STUDIO_CATEGORIES,
  STUDIO_SCENES,
  StudioCategory,
  StudioError,
  StudioScene,
  getJob,
  isStudioConfigured,
  startGenerations,
} from '../services/studioService';
import sharp from 'sharp';
import { detectColour, isNamingConfigured, suggestName } from '../services/namingService';

/**
 * Numera Studio (owner-only):
 *   GET  /api/studio/status    -> {configured}
 *   POST /api/studio/generate  -> 201 {jobs: [{id}]}   (multipart: file x1-4 (same piece), category, scene, variants)
 *   GET  /api/studio/jobs/:id  -> {id, status, image_url?, error?}
 *   POST /api/studio/name      -> {name}   (JSON: category, fabric, colour, work, pieces, occasion, notes?, image_url?)
 *   POST /api/studio/colour    -> {colour, base}   (multipart: file x1-4 = the owner's original photos, category)
 * Errors: {"error": string, "code": string}.
 */

const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const MAX_PHOTOS = 4; // photos of one piece (angles, close-ups)

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: MAX_PHOTOS, fields: 10 },
  fileFilter: (_req, file, cb) => {
    // The real type is sniffed from the bytes later; some clients send octet-stream.
    if (file.mimetype.startsWith('image/') || file.mimetype === 'application/octet-stream') cb(null, true);
    else cb(new StudioError(400, 'bad_request', 'Please upload a photo (JPEG, PNG or WebP).'));
  },
});

const generateRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({ error: 'Too many generations - please wait a few minutes and try again.', code: 'rate_limited' });
  },
});

function sendError(res: Response, err: StudioError): void {
  res.status(err.status).json({ error: err.message, code: err.code });
}

/** Checked before multer reads the upload, so the app gets a clear answer fast. */
function requireConfigured(_req: Request, res: Response, next: NextFunction): void {
  if (!isStudioConfigured()) {
    sendError(res, new StudioError(503, 'not_configured', 'Numera Studio is not set up yet: ELEVENLABS_API_KEY is missing on the server.'));
    return;
  }
  next();
}

/** Runs multer and turns its errors (size, field count, file type) into 400 bad_request. */
function receivePhoto(req: Request, res: Response, next: NextFunction): void {
  upload.array('file', MAX_PHOTOS)(req, res, (err: unknown) => {
    if (!err) return next();
    if (err instanceof StudioError) return sendError(res, err);
    if (err instanceof multer.MulterError) {
      const message =
        err.code === 'LIMIT_FILE_SIZE'
          ? 'Photo is too large - the limit is 8 MB.'
          : err.code === 'LIMIT_UNEXPECTED_FILE' || err.code === 'LIMIT_FILE_COUNT'
            ? `Send up to ${MAX_PHOTOS} photos, each in a field named "file".`
            : `Invalid upload (${err.code}).`;
      return sendError(res, new StudioError(400, 'bad_request', message));
    }
    return sendError(res, new StudioError(400, 'bad_request', 'Could not read the upload.'));
  });
}

/** Identifies the image from its bytes; ElevenLabs accepts JPEG, PNG and WebP. */
function sniffImageType(buf: Buffer): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

function field(body: unknown, name: string): string | undefined {
  const v = body && typeof body === 'object' ? (body as Record<string, unknown>)[name] : undefined;
  return typeof v === 'string' && v.trim() !== '' ? v.trim() : undefined;
}

/** All uploaded photos of the piece, each checked to really be a JPEG/PNG/WebP. */
function uploadedPhotos(req: Request): { buffer: Buffer; mimeType: 'image/jpeg' | 'image/png' | 'image/webp' }[] {
  const files = (Array.isArray(req.files) ? req.files : []).filter((f) => f.size > 0);
  if (files.length === 0) throw new StudioError(400, 'bad_request', 'No photo provided (multipart field "file").');
  return files.map((f) => {
    const mimeType = sniffImageType(f.buffer);
    if (!mimeType) throw new StudioError(400, 'bad_request', 'Unsupported image format - please send JPEG, PNG or WebP photos.');
    return { buffer: f.buffer, mimeType };
  });
}

async function status(_req: AuthedRequest, res: Response): Promise<void> {
  res.json({ configured: isStudioConfigured() });
}

async function generate(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const photos = uploadedPhotos(req);

    const category = field(req.body, 'category');
    if (!category || !(STUDIO_CATEGORIES as readonly string[]).includes(category)) {
      throw new StudioError(400, 'bad_request', `category must be one of: ${STUDIO_CATEGORIES.join(', ')}.`);
    }

    const scene = field(req.body, 'scene') ?? 'studio';
    if (!(STUDIO_SCENES as readonly string[]).includes(scene)) {
      throw new StudioError(400, 'bad_request', 'scene must be one of: studio, haveli, eid.');
    }

    const variantsRaw = field(req.body, 'variants') ?? '2';
    if (!/^[1-3]$/.test(variantsRaw)) throw new StudioError(400, 'bad_request', 'variants must be 1, 2 or 3.');

    const jobs = await startGenerations(
      photos,
      category as StudioCategory,
      scene as StudioScene,
      Number(variantsRaw),
    );
    res.status(201).json({ jobs });
  } catch (err) {
    next(err);
  }
}

async function job(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    res.json(await getJob(String(req.params.id ?? '')));
  } catch (err) {
    next(err);
  }
}

const nameRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many name requests. Try again in a few minutes.', code: 'rate_limited' },
});

function text(body: unknown, key: string, max: number, required: boolean): string {
  const raw = body && typeof body === 'object' ? (body as Record<string, unknown>)[key] : undefined;
  const value = typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim().slice(0, max) : '';
  if (required && !value) throw new StudioError(400, 'bad_request', `${key} is required.`);
  return value;
}

async function name(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const category = text(req.body, 'category', 20, true);
    if (!(STUDIO_CATEGORIES as readonly string[]).includes(category)) {
      throw new StudioError(400, 'bad_request', `category must be one of: ${STUDIO_CATEGORIES.join(', ')}.`);
    }
    const result = await suggestName({
      category: category as StudioCategory,
      fabric: text(req.body, 'fabric', 80, true),
      colour: text(req.body, 'colour', 80, true),
      work: text(req.body, 'work', 160, true),
      pieces: text(req.body, 'pieces', 160, true),
      occasion: text(req.body, 'occasion', 80, true),
      notes: text(req.body, 'notes', 400, false) || undefined,
      imageUrl: text(req.body, 'image_url', 600, false) || undefined,
    });
    res.json({ name: result });
  } catch (err) {
    next(err);
  }
}

/** Reads the garment colour from the owner's original photo (true colour, luxe name). */
async function colour(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const photos = uploadedPhotos(req);
    const category = field(req.body, 'category');
    if (!category || !(STUDIO_CATEGORIES as readonly string[]).includes(category)) {
      throw new StudioError(400, 'bad_request', `category must be one of: ${STUDIO_CATEGORIES.join(', ')}.`);
    }
    let jpegs: Buffer[];
    try {
      // 1568px is the most detail Claude uses (smaller when several photos are sent together).
      const side = photos.length > 1 ? 1092 : 1568;
      jpegs = await Promise.all(
        photos.map((p) => sharp(p.buffer).rotate().resize(side, side, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 92 }).toBuffer()),
      );
    } catch {
      throw new StudioError(400, 'bad_request', 'A photo could not be read. Please try another photo.');
    }
    const result = await detectColour(
      jpegs.map((j) => ({ data: j.toString('base64'), mediaType: 'image/jpeg' as const })),
      category as StudioCategory,
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export const studioRoutes = Router();

studioRoutes.get('/status', requireOwner, status);
studioRoutes.post('/generate', requireOwner, generateRateLimit, requireConfigured, receivePhoto, generate);
studioRoutes.get('/jobs/:id', requireOwner, job);
studioRoutes.post('/name', requireOwner, nameRateLimit, name);
studioRoutes.post('/colour', requireOwner, nameRateLimit, receivePhoto, colour);
studioRoutes.get('/name/status', requireOwner, (_req: Request, res: Response) => {
  res.json({ configured: isNamingConfigured() });
});

// Contract-shaped errors for this router; anything unexpected falls through to the app handler.
studioRoutes.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
  if (err instanceof StudioError) {
    if (err.status >= 500) {
      // eslint-disable-next-line no-console
      console.error(`[studio] ${err.code}: ${err.message}`);
    }
    sendError(res, err);
    return;
  }
  next(err);
});

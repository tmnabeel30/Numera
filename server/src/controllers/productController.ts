import { Request, Response, NextFunction } from 'express';
import * as service from '../services/productService';
import { httpError } from '../middleware/errorHandler';
import { CATEGORY_KEYS, Category, ProductInput } from '../types';

const CATEGORIES: readonly Category[] = CATEGORY_KEYS;

/** Validate + coerce an incoming product body. `partial` allows missing fields (PATCH). */
function validate(body: Record<string, unknown>, partial = false): Partial<ProductInput> {
  const out: Partial<ProductInput> = {};

  if (!partial || body.name !== undefined) {
    if (typeof body.name !== 'string' || !body.name.trim()) throw httpError(400, 'Name is required');
    out.name = body.name.trim();
  }
  if (!partial || body.price !== undefined) {
    const price = Number(body.price);
    if (!Number.isFinite(price) || price < 1) throw httpError(400, 'Price must be a positive number');
    out.price = price;
  }
  if (!partial || body.category !== undefined) {
    if (!CATEGORIES.includes(body.category as Category)) throw httpError(400, `Category must be one of: ${CATEGORIES.join(', ')}`);
    out.category = body.category as Category;
  }
  if (!partial || body.original_price !== undefined) {
    if (body.original_price === null || body.original_price === undefined || body.original_price === '') {
      out.original_price = null;
    } else {
      const op = Number(body.original_price);
      if (!Number.isFinite(op) || op < 1) throw httpError(400, 'Old price must be a positive number');
      out.original_price = op;
    }
  }
  if (body.description !== undefined) out.description = String(body.description);
  if (body.image_urls !== undefined) {
    if (!Array.isArray(body.image_urls)) throw httpError(400, 'image_urls must be a list');
    const urls = body.image_urls.map(String).filter((u) => u.trim() !== '');
    if (urls.length > 6) throw httpError(400, 'A maximum of 6 photos per item');
    out.image_urls = urls;
    out.image_url = urls[0] ?? ''; // keep the cover photo in sync
  } else if (body.image_url !== undefined) {
    out.image_url = String(body.image_url);
  }
  if (body.sizes !== undefined) {
    if (!Array.isArray(body.sizes)) throw httpError(400, 'sizes must be a list');
    const sizes = body.sizes.map((s) => String(s).trim()).filter(Boolean);
    if (sizes.length > 12) throw httpError(400, 'A maximum of 12 sizes per item');
    if (sizes.some((s) => s.length > 30)) throw httpError(400, 'Size labels must be short');
    out.sizes = sizes;
  }
  if (body.sold_out_sizes !== undefined) {
    if (!Array.isArray(body.sold_out_sizes)) throw httpError(400, 'sold_out_sizes must be a list');
    const soldOut = body.sold_out_sizes.map((s) => String(s).trim()).filter(Boolean);
    if (soldOut.length > 12) throw httpError(400, 'A maximum of 12 sizes per item');
    if (soldOut.some((s) => s.length > 30)) throw httpError(400, 'Size labels must be short');
    out.sold_out_sizes = soldOut;
  }
  if (body.featured !== undefined) out.featured = Boolean(body.featured);
  if (body.sold_out !== undefined) out.sold_out = Boolean(body.sold_out);
  if (body.listed !== undefined) out.listed = Boolean(body.listed);
  if (body.stock !== undefined) {
    if (body.stock === null || typeof body.stock !== 'object' || Array.isArray(body.stock))
      throw httpError(400, 'stock must be an object of size → count');
    const stock: Record<string, number> = {};
    for (const [key, value] of Object.entries(body.stock as Record<string, unknown>)) {
      const size = String(key).trim();
      if (!size || size.length > 30) throw httpError(400, 'Size labels must be short');
      const qty = Number(value);
      if (!Number.isInteger(qty) || qty < 0 || qty > 100000) throw httpError(400, `Stock for ${size} must be a whole number from 0`);
      stock[size] = qty;
    }
    if (Object.keys(stock).length > 13) throw httpError(400, 'Too many stock entries');
    out.stock = stock;
  }

  return out;
}

export async function list(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    res.json(await service.listProducts());
  } catch (err) {
    next(err);
  }
}

export async function getOne(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const product = await service.getProduct(req.params.id);
    if (!product) {
      res.status(404).json({ error: 'Product not found' });
      return;
    }
    res.json(product);
  } catch (err) {
    next(err);
  }
}

export async function create(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const input = validate(req.body) as ProductInput;
    res.status(201).json(await service.createProduct(input));
  } catch (err) {
    next(err);
  }
}

export async function update(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const input = validate(req.body, true);
    res.json(await service.updateProduct(req.params.id, input));
  } catch (err) {
    next(err);
  }
}

export async function remove(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    await service.deleteProduct(req.params.id);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}

export async function reorder(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { ids } = req.body as { ids?: unknown };
    if (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string')) {
      res.status(400).json({ error: 'ids must be an array of strings' });
      return;
    }
    await service.reorderProducts(ids as string[]);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}

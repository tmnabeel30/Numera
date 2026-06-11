import { Request, Response, NextFunction } from 'express';
import * as service from '../services/orderService';
import { httpError } from '../middleware/errorHandler';
import { UserRequest } from '../middleware/requireUser';
import { OrderInput, OrderStatus } from '../types';

const STATUSES: OrderStatus[] = ['pending', 'confirmed', 'delivered', 'cancelled'];
const MAX_QTY = 20;

/** Indian mobile: optional +91/91/0 prefix, then 10 digits starting 6–9. */
function normalizePhone(raw: unknown): string {
  const digits = String(raw ?? '').replace(/[^\d]/g, '');
  const local = digits.replace(/^(91|0)(?=\d{10}$)/, '');
  if (!/^[6-9]\d{9}$/.test(local)) throw httpError(400, 'Enter a valid 10-digit mobile number');
  return local;
}

function validate(body: Record<string, unknown>, opts?: { addressOptional?: boolean }): OrderInput {
  const name = typeof body.customer_name === 'string' ? body.customer_name.trim() : '';
  if (!name) throw httpError(400, 'Name is required');
  if (name.length > 80) throw httpError(400, 'Name is too long');

  const phone = normalizePhone(body.phone);

  const address = typeof body.address === 'string' ? body.address.trim() : '';
  if (!opts?.addressOptional && address.length < 10)
    throw httpError(400, 'Please give a full delivery address');
  if (address.length > 500) throw httpError(400, 'Address is too long');

  const note = typeof body.note === 'string' ? body.note.trim().slice(0, 500) : '';

  if (!Array.isArray(body.items) || body.items.length === 0)
    throw httpError(400, 'Your bag is empty');
  if (body.items.length > 30) throw httpError(400, 'Too many items in one order');

  const items = (body.items as Record<string, unknown>[]).map((i) => {
    const product_id = typeof i.product_id === 'string' ? i.product_id : '';
    const qty = Number(i.qty);
    const size = typeof i.size === 'string' ? i.size.trim().slice(0, 30) : undefined;
    if (!product_id) throw httpError(400, 'Invalid item in bag');
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY)
      throw httpError(400, `Quantity must be between 1 and ${MAX_QTY}`);
    return size ? { product_id, qty, size } : { product_id, qty };
  });

  return { customer_name: name, phone, address, note, items };
}

export async function create(req: UserRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const input = validate(req.body ?? {});
    res.status(201).json(await service.createOrder(input, req.userId));
  } catch (err) {
    next(err);
  }
}

/** Owner records an order taken over the phone or in the shop. */
export async function createManual(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const input = validate(req.body ?? {}, { addressOptional: true });
    res.status(201).json(await service.createOrder(input, undefined, { manual: true }));
  } catch (err) {
    next(err);
  }
}

/** The logged-in customer's own orders. */
export async function mine(req: UserRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    res.json(await service.listOrdersForUser(req.userId!));
  } catch (err) {
    next(err);
  }
}

export async function list(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    res.json(await service.listOrders());
  } catch (err) {
    next(err);
  }
}

export async function updateStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const status = req.body?.status as OrderStatus;
    if (!STATUSES.includes(status))
      throw httpError(400, `Status must be one of: ${STATUSES.join(', ')}`);
    res.json(await service.updateOrderStatus(req.params.id, status));
  } catch (err) {
    next(err);
  }
}

import { z } from 'zod';
import { objectId, pageQuery } from '../../utils/schema.js';
import { MOVEMENT_TYPES, WAREHOUSE_TYPES } from './inventory.constants.js';

const quantity = z.number().int().positive();
const reason = z.string().trim().min(3).max(200);
const target = { product: objectId, warehouse: objectId };

export const createWarehouse = z.object({
  name: z.string().trim().min(2).max(80),
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{2,12}$/, 'Use 2-12 letters, numbers or hyphens'),
  branch: objectId,
  type: z.enum(WAREHOUSE_TYPES).optional(),
});
export const updateWarehouse = createWarehouse.omit({ branch: true }).extend({ isActive: z.boolean() }).partial();

export const stockChange = z.object({
  ...target,
  quantity,
  reason: reason.optional(),
  reference: z.string().trim().max(60).optional(),
});
export const adjustment = z.object({ ...target, quantity: z.number().int().min(0), reason });
export const transfer = z.object({
  product: objectId,
  fromWarehouse: objectId,
  toWarehouse: objectId,
  quantity,
  reason: reason.optional(),
});

const filters = pageQuery.extend({ product: objectId.optional(), warehouse: objectId.optional(), branch: objectId.optional() });
export const listStock = filters;
export const listMovements = filters.extend({ type: z.enum(MOVEMENT_TYPES).optional() });

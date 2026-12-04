import { z } from 'zod';
import { objectId, pageQuery } from '../../utils/schema.js';

export const listSuppliersQuery = pageQuery.extend({
  q: z.string().trim().max(100).optional(),
  activeOnly: z.coerce.boolean().optional(),
});

export const createSupplierBody = z.object({
  name: z.string().trim().min(2).max(160),
  city: z.string().trim().max(80).optional(),
  specialty: z.string().trim().max(160).optional(),
  phone: z.string().trim().max(30).optional(),
  email: z.string().trim().email().optional().or(z.literal('')),
  gstin: z.string().trim().max(24).optional(),
  balance: z.coerce.number().min(0).default(0),
  rating: z.coerce.number().min(0).max(5).default(4.8),
});

export const updateSupplierBody = createSupplierBody.partial().extend({
  isActive: z.boolean().optional(),
  activeOrders: z.coerce.number().int().min(0).optional(),
});

export const listPurchasesQuery = pageQuery.extend({
  kind: z.enum(['order', 'request']).optional(),
  status: z.enum(['Requested', 'Approved', 'In Transit', 'Received', 'Cancelled']).optional(),
  supplier: objectId.optional(),
});

export const createPurchaseBody = z.object({
  kind: z.enum(['order', 'request']).default('order'),
  supplier: objectId.optional(),
  supplierName: z.string().trim().min(2).max(160).optional(),
  branch: objectId.optional(),
  itemsDescription: z.string().trim().min(2).max(300),
  weightGrams: z.coerce.number().min(0).default(0),
  amount: z.coerce.number().min(0),
  status: z.enum(['Requested', 'Approved', 'In Transit', 'Received']).optional(),
  notes: z.string().trim().max(500).optional(),
});

export const updatePurchaseStatusBody = z.object({
  status: z.enum(['Requested', 'Approved', 'In Transit', 'Received', 'Cancelled']),
  notes: z.string().trim().max(500).optional(),
});

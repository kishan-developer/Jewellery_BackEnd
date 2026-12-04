import { z } from 'zod';
import { objectId, pageQuery } from '../../utils/schema.js';

export const listRequestsQuery = pageQuery.extend({
  status: z.enum(['Pending', 'Approved', 'Fulfilled', 'Rejected']).optional(),
  branch: objectId.optional(),
});

export const createRequestBody = z.object({
  branch: objectId.optional(),
  branchName: z.string().trim().max(120).optional(),
  product: objectId.optional(),
  sku: z.string().trim().max(64).optional(),
  itemName: z.string().trim().min(2).max(160),
  quantity: z.coerce.number().int().min(1).max(10000),
  notes: z.string().trim().max(500).optional(),
});

export const updateRequestStatusBody = z.object({
  status: z.enum(['Pending', 'Approved', 'Fulfilled', 'Rejected']),
  notes: z.string().trim().max(500).optional(),
});

export const listAuditsQuery = pageQuery.extend({
  branch: objectId.optional(),
});

export const createAuditBody = z.object({
  branch: objectId.optional(),
  branchName: z.string().trim().max(120).optional(),
  warehouse: objectId.optional(),
  warehouseName: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(500).optional(),
  items: z
    .array(
      z.object({
        sku: z.string().trim().min(1).max(64),
        productName: z.string().trim().min(1).max(160),
        warehouse: z.string().trim().max(120).optional(),
        systemQty: z.coerce.number().int().min(0),
        physicalQty: z.coerce.number().int().min(0),
      }),
    )
    .min(1),
});

export const listDamagedQuery = pageQuery.extend({
  status: z.enum(['Reported', 'In Workshop', 'Restored', 'Melted']).optional(),
  branch: objectId.optional(),
});

export const createDamagedBody = z.object({
  branch: objectId.optional(),
  branchName: z.string().trim().max(120).optional(),
  product: objectId.optional(),
  sku: z.string().trim().max(64).optional(),
  productName: z.string().trim().min(2).max(160),
  netWeightGrams: z.coerce.number().min(0).default(0),
  issue: z.string().trim().min(3).max(400),
  disposition: z.string().trim().max(200).optional(),
  status: z.enum(['Reported', 'In Workshop', 'Restored', 'Melted']).optional(),
});

export const updateDamagedBody = z.object({
  disposition: z.string().trim().min(2).max(200).optional(),
  status: z.enum(['Reported', 'In Workshop', 'Restored', 'Melted']).optional(),
  issue: z.string().trim().min(3).max(400).optional(),
});

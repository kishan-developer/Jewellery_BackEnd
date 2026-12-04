import { z } from 'zod';
import { objectId, pageQuery } from '../../utils/schema.js';

export const listRepairsQuery = pageQuery.extend({
  status: z.enum(['Received', 'In Workshop', 'Ready for Pickup', 'Delivered', 'Cancelled']).optional(),
});

export const createRepairBody = z.object({
  customer: objectId.optional(),
  customerName: z.string().trim().min(2).max(120),
  customerPhone: z.string().trim().max(30).optional(),
  itemDescription: z.string().trim().min(3).max(300),
  goldsmith: z.string().trim().max(120).optional(),
  branch: objectId.optional(),
  dueDate: z.coerce.date().optional(),
  estimate: z.coerce.number().min(0).default(0),
  notes: z.string().trim().max(500).optional(),
});

export const updateRepairStatusBody = z.object({
  status: z.enum(['Received', 'In Workshop', 'Ready for Pickup', 'Delivered', 'Cancelled']),
  goldsmith: z.string().trim().max(120).optional(),
  estimate: z.coerce.number().min(0).optional(),
  notes: z.string().trim().max(500).optional(),
});

export const listExchangesQuery = pageQuery.extend({
  status: z.enum(['Pending Assay', 'Assay Verified', 'Completed', 'Cancelled']).optional(),
});

export const createExchangeBody = z.object({
  customer: objectId.optional(),
  customerName: z.string().trim().min(2).max(120),
  branch: objectId.optional(),
  oldGoldDescription: z.string().trim().min(3).max(240),
  weightGrams: z.coerce.number().min(0).default(0),
  purity: z.string().trim().max(24).default('22K'),
  evaluatedValue: z.coerce.number().min(0),
  newOrderDescription: z.string().trim().max(240).optional(),
  status: z.enum(['Pending Assay', 'Assay Verified', 'Completed']).optional(),
  notes: z.string().trim().max(500).optional(),
});

export const updateExchangeStatusBody = z.object({
  status: z.enum(['Pending Assay', 'Assay Verified', 'Completed', 'Cancelled']),
  evaluatedValue: z.coerce.number().min(0).optional(),
  notes: z.string().trim().max(500).optional(),
});

export const listCustomRequestsQuery = pageQuery.extend({
  status: z.enum(['Submitted', 'Reviewing', 'Quoted', 'In Crafting', 'Completed', 'Cancelled']).optional(),
});

export const createCustomRequestBody = z.object({
  designDescription: z.string().trim().min(5).max(500),
  estimatedBudget: z.string().trim().max(80).optional(),
  preferredPurity: z.string().trim().max(60).optional(),
  notes: z.string().trim().max(500).optional(),
});

export const updateCustomRequestStatusBody = z.object({
  status: z.enum(['Submitted', 'Reviewing', 'Quoted', 'In Crafting', 'Completed', 'Cancelled']),
  quotedAmount: z.coerce.number().min(0).optional(),
  notes: z.string().trim().max(500).optional(),
});

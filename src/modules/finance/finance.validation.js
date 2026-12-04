import { z } from 'zod';
import { objectId, pageQuery } from '../../utils/schema.js';

export const listExpensesQuery = pageQuery.extend({
  kind: z.enum(['expense', 'request']).optional(),
  status: z.enum(['Pending', 'Approved', 'Settled', 'Rejected']).optional(),
});

export const createExpenseBody = z.object({
  kind: z.enum(['expense', 'request']).default('expense'),
  party: z.string().trim().min(2).max(160),
  category: z.string().trim().max(80).default('Operations'),
  channel: z.string().trim().max(80).default('NEFT'),
  amount: z.coerce.number().positive(),
  status: z.enum(['Pending', 'Approved', 'Settled']).optional(),
  branch: objectId.optional(),
  notes: z.string().trim().max(500).optional(),
});

export const updateExpenseStatusBody = z.object({
  status: z.enum(['Pending', 'Approved', 'Settled', 'Rejected']),
  notes: z.string().trim().max(500).optional(),
});

export const listCashBookQuery = pageQuery.extend({
  direction: z.enum(['in', 'out']).optional(),
});

export const createCashBookBody = z.object({
  direction: z.enum(['in', 'out']),
  party: z.string().trim().min(2).max(160),
  description: z.string().trim().max(300).optional(),
  amount: z.coerce.number().positive(),
  branch: objectId.optional(),
});

export const createBankAccountBody = z.object({
  bank: z.string().trim().min(2).max(120),
  accountNumberMasked: z.string().trim().min(4).max(32),
  branch: z.string().trim().max(120).optional(),
  ifsc: z.string().trim().max(20).optional(),
  type: z.string().trim().max(80).default('Current Account'),
  balance: z.coerce.number().default(0),
  isPrimary: z.boolean().optional(),
});

export const updateBankAccountBody = createBankAccountBody.partial().extend({
  isActive: z.boolean().optional(),
});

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

export const listTransactionsQuery = z.object({
  paymentMethod: z.enum(['Razorpay', 'Cash', 'UPI', 'Card', 'Bank']).optional(),
  direction: z.enum(['in', 'out']).optional(),
  status: z.string().trim().max(40).optional(),
  type: z.string().trim().max(40).optional(),
  source: z.enum(['order', 'manual', 'cashbook', 'expense', 'purchase']).optional(),
  q: z.string().trim().max(120).optional(),
  dateFrom: z.string().trim().max(20).optional(),
  dateTo: z.string().trim().max(20).optional(),
});

export const createManualTransactionBody = z.object({
  date: z.string().trim().min(8).max(20).optional(),
  party: z.string().trim().min(2).max(160),
  paymentMethod: z.enum(['Razorpay', 'Cash', 'UPI', 'Card', 'Bank']).default('Cash'),
  channel: z.string().trim().max(120).optional(),
  type: z.enum(['Sale', 'Advance', 'Cash Receipt', 'Cash Outflow', 'Purchase', 'Expense', 'Refund']).default('Sale'),
  direction: z.enum(['in', 'out']).default('in'),
  amount: z.coerce.number().positive(),
  status: z.enum(['Settled', 'Pending Balance', 'Pending', 'Refunded', 'Failed']).default('Settled'),
  referenceId: z.string().trim().max(120).optional(),
  receiptImage: z.string().trim().max(2048).optional(),
  receiptImages: z.array(z.string().trim().max(2048)).max(12).optional(),
  notes: z.string().trim().max(500).optional(),
  branch: objectId.optional(),
});

export const updateManualTransactionStatusBody = z.object({
  status: z.enum(['Settled', 'Pending Balance', 'Pending', 'Refunded', 'Failed']),
  notes: z.string().trim().max(500).optional(),
});

export const updateManualTransactionBody = z.object({
  status: z.enum(['Settled', 'Pending Balance', 'Pending', 'Refunded', 'Failed']).optional(),
  notes: z.string().trim().max(500).optional(),
  referenceId: z.string().trim().max(120).optional(),
  receiptImage: z.string().trim().max(2048).optional(),
  receiptImages: z.array(z.string().trim().max(2048)).max(12).optional(),
});

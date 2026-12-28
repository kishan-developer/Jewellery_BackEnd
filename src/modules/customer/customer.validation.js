import { z } from 'zod';
import { pageQuery } from '../../utils/schema.js';

export const createAddressBody = z.object({
  label: z.string().trim().min(2).max(60),
  recipientName: z.string().trim().max(120).optional(),
  line1: z.string().trim().min(5).max(300),
  city: z.string().trim().max(80).default('Lucknow'),
  state: z.string().trim().max(80).default('Uttar Pradesh'),
  pincode: z.string().trim().max(16).optional(),
  phone: z.string().trim().min(7).max(24),
  isDefault: z.boolean().optional(),
});

export const updateAddressBody = createAddressBody.partial();

export const wishlistProductParams = z.object({
  productId: z.string().trim().min(1).max(120),
});

export const addWishlistBody = z
  .object({
    name: z.string().trim().max(160).optional(),
  })
  .optional();

export const createGoldSchemeBody = z.object({
  planName: z.string().trim().min(3).max(140).default('Swarna Samriddhi 11+1 Gold Plan'),
  monthlyAmount: z.coerce.number().min(1000).max(500000),
  totalInstallments: z.coerce.number().int().min(6).max(24).default(11),
});

export const payInstallmentBody = z.object({
  amount: z.coerce.number().positive().optional(),
  monthLabel: z.string().trim().max(40).optional(),
});

export const listTicketsQuery = pageQuery.extend({
  status: z.enum(['Open', 'In Progress', 'Resolved', 'Closed']).optional(),
});

export const createTicketBody = z.object({
  customerName: z.string().trim().min(2).max(120).optional(),
  customerEmail: z.union([z.email(), z.literal('')]).optional(),
  customerPhone: z.union([z.string().trim().min(6).max(24), z.literal('')]).optional(),
  subject: z.string().trim().min(3).max(200),
  message: z.string().trim().max(2000).optional(),
  category: z.string().trim().max(80).default('General'),
});

export const updateTicketBody = z.object({
  status: z.enum(['Open', 'In Progress', 'Resolved', 'Closed']).optional(),
  resolutionNote: z.string().trim().max(1000).optional(),
});

import { z } from 'zod';

export const createBranch = z.object({
  name: z.string().trim().min(2).max(80),
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{2,12}$/, 'Use 2-12 letters, numbers or hyphens'),
  address: z.string().trim().max(300).optional(),
  phone: z.string().trim().max(20).optional(),
});

export const updateBranch = createBranch.extend({ isActive: z.boolean() }).partial();

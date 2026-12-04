import { z } from 'zod';

export const createCategory = z.object({
  name: z.string().trim().min(2).max(60),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and hyphens'),
  description: z.string().trim().max(300).optional(),
});

export const updateCategory = createCategory.extend({ isActive: z.boolean() }).partial();

import { z } from 'zod';

export const createCategory = z.object({
  name: z.string().trim().min(2).max(60),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and hyphens'),
  description: z.string().trim().max(500).optional(),
  image: z.string().trim().max(2048).optional(),
  images: z.array(z.string().trim().max(2048)).max(12).optional(),
  isActive: z.boolean().optional(),
});

export const updateCategory = createCategory.partial();

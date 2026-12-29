import { z } from 'zod';
import { objectId, pageQuery } from '../../utils/schema.js';

// bcrypt ignores everything after 72 bytes.
export const password = z.string().min(8).max(72);
export const profile = {
  name: z.string().trim().min(2).max(80),
  phone: z.string().trim().regex(/^\+?[0-9]{7,15}$/, 'Invalid phone number').optional(),
};

const sidebarPages = z.array(z.string().trim().min(1).max(120)).nullable().optional();

export const createUser = z.object({
  ...profile,
  email: z.email().trim().toLowerCase(),
  password,
  role: objectId,
  branch: objectId.optional(),
  sidebarPages,
});

export const updateUser = z
  .object({ ...profile, password, role: objectId, branch: objectId.nullable(), sidebarPages: z.array(z.string().trim().min(1).max(120)).nullable(), isActive: z.boolean() })
  .partial();

export const listUsers = pageQuery.extend({
  role: objectId.optional(),
  branch: objectId.optional(),
  q: z.string().trim().max(80).optional(),
});

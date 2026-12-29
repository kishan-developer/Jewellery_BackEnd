import { z } from 'zod';
import { PERMISSIONS } from './role.constants.js';

const permissions = z.array(z.enum(PERMISSIONS));
const sidebarPages = z.array(z.string().trim().min(1).max(120));

export const createRole = z.object({
  name: z.string().trim().toLowerCase().regex(/^[a-z][a-z0-9-]{1,39}$/, 'Use lowercase letters, numbers and hyphens'),
  label: z.string().trim().min(2).max(60),
  permissions: permissions.default([]),
  sidebarPages: sidebarPages.optional(),
});

export const updateRole = z.object({ label: z.string().trim().min(2).max(60), permissions, sidebarPages }).partial();

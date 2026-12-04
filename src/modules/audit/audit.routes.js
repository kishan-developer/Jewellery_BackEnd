import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middlewares/authMiddleware.js';
import { requirePermission } from '../../middlewares/permissionMiddleware.js';
import { validate } from '../../middlewares/validationMiddleware.js';
import { objectId, pageQuery } from '../../utils/schema.js';
import * as controller from './audit.controller.js';

const query = pageQuery.extend({
  entity: z.string().max(50).optional(),
  entityId: objectId.optional(),
  actor: objectId.optional(),
});

export const auditRoutes = Router().get(
  '/',
  authenticate,
  requirePermission('audit.read'),
  validate({ query }),
  controller.list,
);

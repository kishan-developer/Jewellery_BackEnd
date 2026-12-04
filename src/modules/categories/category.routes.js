import { Router } from 'express';
import { authenticate, optionalAuth } from '../../middlewares/authMiddleware.js';
import { requirePermission } from '../../middlewares/permissionMiddleware.js';
import { validate } from '../../middlewares/validationMiddleware.js';
import { idParams } from '../../utils/schema.js';
import * as controller from './category.controller.js';
import { createCategory, updateCategory } from './category.validation.js';

const manage = [authenticate, requirePermission('categories.manage')];

export const categoryRoutes = Router()
  .get('/', optionalAuth, controller.list)
  .post('/', manage, validate({ body: createCategory }), controller.create)
  .patch('/:id', manage, validate({ params: idParams, body: updateCategory }), controller.update)
  .delete('/:id', manage, validate({ params: idParams }), controller.remove);

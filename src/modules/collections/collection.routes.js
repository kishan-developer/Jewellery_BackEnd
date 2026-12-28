import { Router } from 'express';
import { authenticate, optionalAuth } from '../../middlewares/authMiddleware.js';
import { requirePermission } from '../../middlewares/permissionMiddleware.js';
import { validate } from '../../middlewares/validationMiddleware.js';
import { idParams } from '../../utils/schema.js';
import * as controller from './collection.controller.js';
import { createCollection, updateCollection } from './collection.validation.js';

const manage = [authenticate, requirePermission('categories.manage')];

export const collectionRoutes = Router()
  .get('/', optionalAuth, controller.list)
  .post('/', manage, validate({ body: createCollection }), controller.create)
  .patch('/:id', manage, validate({ params: idParams, body: updateCollection }), controller.update)
  .delete('/:id', manage, validate({ params: idParams }), controller.remove);

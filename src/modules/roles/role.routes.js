import { Router } from 'express';
import { authenticate } from '../../middlewares/authMiddleware.js';
import { requirePermission } from '../../middlewares/permissionMiddleware.js';
import { validate } from '../../middlewares/validationMiddleware.js';
import { idParams } from '../../utils/schema.js';
import * as controller from './role.controller.js';
import { createRole, updateRole } from './role.validation.js';

export const roleRoutes = Router()
  .use(authenticate)
  .get('/', requirePermission('roles.read'), controller.list)
  .post('/', requirePermission('roles.manage'), validate({ body: createRole }), controller.create)
  .patch('/:id', requirePermission('roles.manage'), validate({ params: idParams, body: updateRole }), controller.update)
  .delete('/:id', requirePermission('roles.manage'), validate({ params: idParams }), controller.remove);

export const permissionRoutes = Router().get('/', authenticate, requirePermission('roles.read'), controller.permissions);

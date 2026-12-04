import { Router } from 'express';
import { authenticate } from '../../middlewares/authMiddleware.js';
import { requirePermission } from '../../middlewares/permissionMiddleware.js';
import { validate } from '../../middlewares/validationMiddleware.js';
import { idParams } from '../../utils/schema.js';
import * as controller from './user.controller.js';
import { createUser, listUsers, updateUser } from './user.validation.js';

export const userRoutes = Router()
  .use(authenticate)
  .get('/', requirePermission('users.read'), validate({ query: listUsers }), controller.list)
  .get('/:id', requirePermission('users.read'), validate({ params: idParams }), controller.get)
  .post('/', requirePermission('users.create'), validate({ body: createUser }), controller.create)
  .patch('/:id', requirePermission('users.update'), validate({ params: idParams, body: updateUser }), controller.update)
  .delete('/:id', requirePermission('users.delete'), validate({ params: idParams }), controller.remove);

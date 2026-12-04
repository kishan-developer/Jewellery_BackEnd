import { Router } from 'express';
import { authenticate } from '../../middlewares/authMiddleware.js';
import { requirePermission } from '../../middlewares/permissionMiddleware.js';
import { validate } from '../../middlewares/validationMiddleware.js';
import { idParams } from '../../utils/schema.js';
import * as controller from './branch.controller.js';
import { createBranch, updateBranch } from './branch.validation.js';

export const branchRoutes = Router()
  .use(authenticate)
  .get('/', requirePermission('branches.read'), controller.list)
  .post('/', requirePermission('branches.manage', 'branches.access-all'), validate({ body: createBranch }), controller.create)
  .patch(
    '/:id',
    requirePermission('branches.manage', 'branches.access-all'),
    validate({ params: idParams, body: updateBranch }),
    controller.update,
  );

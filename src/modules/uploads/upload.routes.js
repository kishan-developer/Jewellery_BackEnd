import { Router } from 'express';
import { authenticate } from '../../middlewares/authMiddleware.js';
import { requirePermission } from '../../middlewares/permissionMiddleware.js';
import * as controller from './upload.controller.js';

export const uploadRoutes = Router()
  .use(authenticate, requirePermission('uploads.manage'))
  .get('/', controller.list)
  .post('/', controller.upload)
  .delete('/:folder/:filename', controller.remove);

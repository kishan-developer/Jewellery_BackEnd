import { Router } from 'express';
import { authenticate } from '../../middlewares/authMiddleware.js';
import { requirePermission } from '../../middlewares/permissionMiddleware.js';
import { validate } from '../../middlewares/validationMiddleware.js';
import { idParams } from '../../utils/schema.js';
import * as controller from './notification.controller.js';
import { listNotificationsQuery, toggleReadBody } from './notification.validation.js';

export const notificationRoutes = Router()
  .use(authenticate, requirePermission('notifications.read'))
  .get('/', validate({ query: listNotificationsQuery }), controller.list)
  .patch('/read-all', controller.readAll)
  .patch('/:id/read', validate({ params: idParams, body: toggleReadBody }), controller.setRead);

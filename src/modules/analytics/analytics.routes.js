import { Router } from 'express';
import { authenticate } from '../../middlewares/authMiddleware.js';
import { requirePermission } from '../../middlewares/permissionMiddleware.js';
import * as controller from './analytics.controller.js';

export const analyticsRoutes = Router()
  .use(authenticate, requirePermission('analytics.read'))
  .get('/overview', controller.overview)
  .get('/customers', controller.customers)
  .get('/sales-report', controller.salesReport);

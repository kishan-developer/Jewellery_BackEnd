import { Router } from 'express';
import { authenticate } from '../../middlewares/authMiddleware.js';
import { publicCache } from '../../middlewares/performanceMiddleware.js';
import { requirePermission } from '../../middlewares/permissionMiddleware.js';
import { validate } from '../../middlewares/validationMiddleware.js';
import * as controller from './setting.controller.js';
import { updateNavigationMenu, updateSettings } from './setting.validation.js';

export const settingRoutes = Router()
  .get('/', publicCache(60, 120), controller.get)
  .patch('/', authenticate, requirePermission('settings.manage'), validate({ body: updateSettings }), controller.update)
  .get('/home-page', publicCache(60, 120), controller.getHomePage)
  .put('/home-page', authenticate, requirePermission('settings.manage'), controller.updateHomePage)
  .get('/navigation', publicCache(60, 120), controller.getNavigation)
  .put(
    '/navigation',
    authenticate,
    requirePermission('settings.manage'),
    validate({ body: updateNavigationMenu }),
    controller.updateNavigation,
  )
  .post('/cache/clear', authenticate, requirePermission('settings.manage'), controller.clearCache);

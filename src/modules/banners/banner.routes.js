import { Router } from 'express';
import { authenticate } from '../../middlewares/authMiddleware.js';
import { publicCache } from '../../middlewares/performanceMiddleware.js';
import { requirePermission } from '../../middlewares/permissionMiddleware.js';
import { validate } from '../../middlewares/validationMiddleware.js';
import { idParams } from '../../utils/schema.js';
import * as controller from './banner.controller.js';
import { createBanner, listBannersQuery, reorderBanners, syncBanners, updateBanner } from './banner.validation.js';

export const bannerRoutes = Router()
  .get('/', publicCache(30, 60), validate({ query: listBannersQuery }), controller.listPublic)
  .get('/all', authenticate, requirePermission('banners.manage'), validate({ query: listBannersQuery }), controller.listAll)
  .post('/', authenticate, requirePermission('banners.manage'), validate({ body: createBanner }), controller.create)
  .put('/', authenticate, requirePermission('banners.manage'), validate({ body: syncBanners }), controller.sync)
  .put('/reorder', authenticate, requirePermission('banners.manage'), validate({ body: reorderBanners }), controller.reorder)
  .patch(
    '/:id',
    authenticate,
    requirePermission('banners.manage'),
    validate({ params: idParams, body: updateBanner }),
    controller.update,
  )
  .delete('/:id', authenticate, requirePermission('banners.manage'), validate({ params: idParams }), controller.remove);

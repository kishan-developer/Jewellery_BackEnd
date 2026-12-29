import { Router } from 'express';
import { authenticate, optionalAuth } from '../../middlewares/authMiddleware.js';
import { publicCache } from '../../middlewares/performanceMiddleware.js';
import { requirePermission } from '../../middlewares/permissionMiddleware.js';
import { validate } from '../../middlewares/validationMiddleware.js';
import { idParams } from '../../utils/schema.js';
import * as controller from './offer.controller.js';
import { createOffer, updateOffer, validateOfferBody } from './offer.validation.js';

export const offerRoutes = Router()
  .get('/', publicCache(20, 60), controller.listPublic)
  .post('/validate', optionalAuth, validate({ body: validateOfferBody }), controller.validateCode)
  .get('/all', authenticate, requirePermission('offers.manage'), controller.listAll)
  .post('/', authenticate, requirePermission('offers.manage'), validate({ body: createOffer }), controller.create)
  .patch('/:id', authenticate, requirePermission('offers.manage'), validate({ params: idParams, body: updateOffer }), controller.update)
  .delete('/:id', authenticate, requirePermission('offers.manage'), validate({ params: idParams }), controller.remove);

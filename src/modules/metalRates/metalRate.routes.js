import { Router } from 'express';
import { authenticate } from '../../middlewares/authMiddleware.js';
import { publicCache } from '../../middlewares/performanceMiddleware.js';
import { requirePermission } from '../../middlewares/permissionMiddleware.js';
import { validate } from '../../middlewares/validationMiddleware.js';
import * as controller from './metalRate.controller.js';
import { history, previewRepricingQuery, setCaratRates, setRate } from './metalRate.validation.js';

export const metalRateRoutes = Router()
  .get('/', publicCache(30, 60), controller.current)
  .get('/carat-rates', publicCache(30, 60), controller.caratRates)
  .post('/carat-rates', authenticate, requirePermission('metal-rates.manage'), validate({ body: setCaratRates }), controller.setCaratRates)
  .get(
    '/preview-repricing',
    authenticate,
    requirePermission('metal-rates.manage'),
    validate({ query: previewRepricingQuery }),
    controller.previewRepricing,
  )
  .get('/history', authenticate, requirePermission('metal-rates.history'), validate({ query: history }), controller.history)
  .post('/', authenticate, requirePermission('metal-rates.manage'), validate({ body: setRate }), controller.set);

import { Router } from 'express';
import { authenticate, optionalAuth } from '../../middlewares/authMiddleware.js';
import { requirePermission } from '../../middlewares/permissionMiddleware.js';
import { validate } from '../../middlewares/validationMiddleware.js';
import { idParams } from '../../utils/schema.js';
import * as controller from './product.controller.js';
import { createProduct, listProducts, lookupParams, slugParams, updateProduct } from './product.validation.js';

export const productRoutes = Router()
  .get('/', optionalAuth, validate({ query: listProducts }), controller.list)
  .get('/lookup/:code', optionalAuth, validate({ params: lookupParams }), controller.lookup)
  .get('/slug/:slug', optionalAuth, validate({ params: slugParams }), controller.getBySlug)
  .get('/:id', optionalAuth, validate({ params: idParams }), controller.get)
  .post('/', authenticate, requirePermission('products.create'), validate({ body: createProduct }), controller.create)
  .patch(
    '/:id',
    authenticate,
    requirePermission('products.update'),
    validate({ params: idParams, body: updateProduct }),
    controller.update,
  )
  .delete('/:id', authenticate, requirePermission('products.delete'), validate({ params: idParams }), controller.remove);

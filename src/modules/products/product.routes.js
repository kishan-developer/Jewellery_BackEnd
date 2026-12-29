import { Router } from 'express';
import { authenticate, optionalAuth } from '../../middlewares/authMiddleware.js';
import { publicCache } from '../../middlewares/performanceMiddleware.js';
import { requirePermission } from '../../middlewares/permissionMiddleware.js';
import { validate } from '../../middlewares/validationMiddleware.js';
import { idParams } from '../../utils/schema.js';
import * as controller from './product.controller.js';
import {
  bulkCreateProducts,
  bulkLookupSkus,
  createProduct,
  deleteProductQuery,
  listProducts,
  lookupParams,
  slugParams,
  updateProduct,
} from './product.validation.js';

export const productRoutes = Router()
  .get('/', optionalAuth, publicCache(15, 30), validate({ query: listProducts }), controller.list)
  .get('/lookup/:code', optionalAuth, validate({ params: lookupParams }), controller.lookup)
  .get('/slug/:slug', optionalAuth, publicCache(15, 30), validate({ params: slugParams }), controller.getBySlug)
  .get('/:id', optionalAuth, publicCache(15, 30), validate({ params: idParams }), controller.get)
  .post(
    '/bulk-lookup',
    authenticate,
    requirePermission('products.create'),
    validate({ body: bulkLookupSkus }),
    controller.bulkLookup,
  )
  .post(
    '/bulk',
    authenticate,
    requirePermission('products.create'),
    validate({ body: bulkCreateProducts }),
    controller.bulkCreate,
  )
  .post('/', authenticate, requirePermission('products.create'), validate({ body: createProduct }), controller.create)
  .patch(
    '/:id',
    authenticate,
    requirePermission('products.update'),
    validate({ params: idParams, body: updateProduct }),
    controller.update,
  )
  .delete(
    '/:id',
    authenticate,
    requirePermission('products.delete'),
    validate({ params: idParams, query: deleteProductQuery }),
    controller.remove,
  );

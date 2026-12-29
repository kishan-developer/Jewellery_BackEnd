import { Router } from 'express';
import { authenticate, optionalAuth } from '../../middlewares/authMiddleware.js';
import { requirePermission } from '../../middlewares/permissionMiddleware.js';
import { validate } from '../../middlewares/validationMiddleware.js';
import { idParams } from '../../utils/schema.js';
import * as controller from './review.controller.js';
import {
  createReview,
  listAdminReviews,
  listProductReviewsQuery,
  productKeyParams,
  updateReviewAdmin,
} from './review.validation.js';

export const reviewRoutes = Router()
  .get(
    '/product/:productKey',
    validate({ params: productKeyParams, query: listProductReviewsQuery }),
    controller.listByProduct,
  )
  .post(
    '/product/:productKey',
    optionalAuth,
    validate({ params: productKeyParams, body: createReview }),
    controller.createForProduct,
  )
  .get('/', authenticate, requirePermission('products.update'), validate({ query: listAdminReviews }), controller.listAdmin)
  .patch(
    '/:id',
    authenticate,
    requirePermission('products.update'),
    validate({ params: idParams, body: updateReviewAdmin }),
    controller.updateAdmin,
  )
  .delete('/:id', authenticate, requirePermission('products.delete'), validate({ params: idParams }), controller.removeAdmin);

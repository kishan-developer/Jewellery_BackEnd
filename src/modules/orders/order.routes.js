import { Router } from 'express';
import { authenticate } from '../../middlewares/authMiddleware.js';
import { requirePermission } from '../../middlewares/permissionMiddleware.js';
import { validate } from '../../middlewares/validationMiddleware.js';
import { idParams } from '../../utils/schema.js';
import * as controller from './order.controller.js';
import { createOrder, listOrdersQuery, updateOrderStatus } from './order.validation.js';

export const orderRoutes = Router()
  .use(authenticate)
  .get('/', validate({ query: listOrdersQuery }), controller.list)
  .get('/:id', validate({ params: idParams }), controller.get)
  .post('/', validate({ body: createOrder }), controller.create)
  .patch(
    '/:id/status',
    requirePermission('orders.manage'),
    validate({ params: idParams, body: updateOrderStatus }),
    controller.updateStatus,
  );

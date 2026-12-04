import { Router } from 'express';
import { authenticate } from '../../middlewares/authMiddleware.js';
import { requirePermission } from '../../middlewares/permissionMiddleware.js';
import { validate } from '../../middlewares/validationMiddleware.js';
import { idParams } from '../../utils/schema.js';
import * as controller from './workshop.controller.js';
import * as schemas from './workshop.validation.js';

export const repairRoutes = Router()
  .use(authenticate)
  .get('/', requirePermission('workshop.read'), validate({ query: schemas.listRepairsQuery }), controller.listRepairs)
  .post('/', requirePermission('workshop.manage'), validate({ body: schemas.createRepairBody }), controller.createRepair)
  .patch(
    '/:id/status',
    requirePermission('workshop.manage'),
    validate({ params: idParams, body: schemas.updateRepairStatusBody }),
    controller.updateRepairStatus,
  );

export const exchangeRoutes = Router()
  .use(authenticate)
  .get('/', requirePermission('workshop.read'), validate({ query: schemas.listExchangesQuery }), controller.listExchanges)
  .post('/', requirePermission('workshop.manage'), validate({ body: schemas.createExchangeBody }), controller.createExchange)
  .patch(
    '/:id/status',
    requirePermission('workshop.manage'),
    validate({ params: idParams, body: schemas.updateExchangeStatusBody }),
    controller.updateExchangeStatus,
  );

export const customRequestRoutes = Router()
  .use(authenticate)
  .get('/', validate({ query: schemas.listCustomRequestsQuery }), controller.listCustomRequests)
  .post('/', validate({ body: schemas.createCustomRequestBody }), controller.createCustomRequest)
  .patch(
    '/:id/status',
    requirePermission('workshop.manage'),
    validate({ params: idParams, body: schemas.updateCustomRequestStatusBody }),
    controller.updateCustomRequestStatus,
  );

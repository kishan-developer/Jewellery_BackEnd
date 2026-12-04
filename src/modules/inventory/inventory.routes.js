import { Router } from 'express';
import { authenticate } from '../../middlewares/authMiddleware.js';
import { requirePermission } from '../../middlewares/permissionMiddleware.js';
import { validate } from '../../middlewares/validationMiddleware.js';
import { idParams } from '../../utils/schema.js';
import * as controller from './inventory.controller.js';
import * as schemas from './inventory.validation.js';
import * as extrasController from './inventoryExtras.controller.js';
import * as extrasSchemas from './inventoryExtras.validation.js';

export const warehouseRoutes = Router()
  .use(authenticate)
  .get('/', requirePermission('warehouses.read'), controller.listWarehouses)
  .post('/', requirePermission('warehouses.manage'), validate({ body: schemas.createWarehouse }), controller.createWarehouse)
  .patch(
    '/:id',
    requirePermission('warehouses.manage'),
    validate({ params: idParams, body: schemas.updateWarehouse }),
    controller.updateWarehouse,
  );

export const inventoryRoutes = Router()
  .use(authenticate)
  .get('/stock', requirePermission('inventory.read'), validate({ query: schemas.listStock }), controller.listStock)
  .get('/movements', requirePermission('inventory.read'), validate({ query: schemas.listMovements }), controller.listMovements)
  .post('/stock-in', requirePermission('inventory.stock-in'), validate({ body: schemas.stockChange }), controller.stockIn)
  .post('/stock-out', requirePermission('inventory.stock-out'), validate({ body: schemas.stockChange }), controller.stockOut)
  .post('/adjustments', requirePermission('inventory.adjust'), validate({ body: schemas.adjustment }), controller.adjust)
  .post('/transfers', requirePermission('inventory.transfer'), validate({ body: schemas.transfer }), controller.transfer)
  // Stock Requests
  .get('/requests', requirePermission('inventory.read'), validate({ query: extrasSchemas.listRequestsQuery }), extrasController.listRequests)
  .post('/requests', requirePermission('inventory.read'), validate({ body: extrasSchemas.createRequestBody }), extrasController.createRequest)
  .patch(
    '/requests/:id/status',
    requirePermission('inventory.transfer'),
    validate({ params: idParams, body: extrasSchemas.updateRequestStatusBody }),
    extrasController.updateRequestStatus,
  )
  // Physical Stock Audits
  .get('/audits', requirePermission('inventory.read'), validate({ query: extrasSchemas.listAuditsQuery }), extrasController.listAudits)
  .post('/audits', requirePermission('inventory.adjust'), validate({ body: extrasSchemas.createAuditBody }), extrasController.createAudit)
  // Damaged Jewellery
  .get('/damaged', requirePermission('inventory.read'), validate({ query: extrasSchemas.listDamagedQuery }), extrasController.listDamaged)
  .post('/damaged', requirePermission('inventory.adjust'), validate({ body: extrasSchemas.createDamagedBody }), extrasController.createDamaged)
  .patch(
    '/damaged/:id',
    requirePermission('inventory.adjust'),
    validate({ params: idParams, body: extrasSchemas.updateDamagedBody }),
    extrasController.updateDamaged,
  );

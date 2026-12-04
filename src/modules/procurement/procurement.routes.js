import { Router } from 'express';
import { authenticate } from '../../middlewares/authMiddleware.js';
import { requirePermission } from '../../middlewares/permissionMiddleware.js';
import { validate } from '../../middlewares/validationMiddleware.js';
import { idParams } from '../../utils/schema.js';
import * as controller from './procurement.controller.js';
import * as schemas from './procurement.validation.js';

export const supplierRoutes = Router()
  .use(authenticate)
  .get('/', requirePermission('suppliers.read'), validate({ query: schemas.listSuppliersQuery }), controller.listSuppliers)
  .post('/', requirePermission('suppliers.manage'), validate({ body: schemas.createSupplierBody }), controller.createSupplier)
  .patch(
    '/:id',
    requirePermission('suppliers.manage'),
    validate({ params: idParams, body: schemas.updateSupplierBody }),
    controller.updateSupplier,
  )
  .delete('/:id', requirePermission('suppliers.manage'), validate({ params: idParams }), controller.deleteSupplier);

export const purchaseRoutes = Router()
  .use(authenticate)
  .get('/', requirePermission('purchases.read'), validate({ query: schemas.listPurchasesQuery }), controller.listPurchases)
  .post('/', requirePermission('purchases.manage'), validate({ body: schemas.createPurchaseBody }), controller.createPurchase)
  .patch(
    '/:id/status',
    requirePermission('purchases.manage'),
    validate({ params: idParams, body: schemas.updatePurchaseStatusBody }),
    controller.updatePurchaseStatus,
  );

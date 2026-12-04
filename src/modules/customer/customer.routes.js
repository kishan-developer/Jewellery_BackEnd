import { Router } from 'express';
import { authenticate } from '../../middlewares/authMiddleware.js';
import { validate } from '../../middlewares/validationMiddleware.js';
import { idParams } from '../../utils/schema.js';
import * as controller from './customer.controller.js';
import * as schemas from './customer.validation.js';

export const addressRoutes = Router()
  .use(authenticate)
  .get('/', controller.listAddresses)
  .post('/', validate({ body: schemas.createAddressBody }), controller.createAddress)
  .patch('/:id', validate({ params: idParams, body: schemas.updateAddressBody }), controller.updateAddress)
  .delete('/:id', validate({ params: idParams }), controller.deleteAddress);

export const wishlistRoutes = Router()
  .use(authenticate)
  .get('/', controller.getWishlist)
  .post('/:productId', validate({ params: schemas.wishlistProductParams }), controller.addToWishlist)
  .delete('/:productId', validate({ params: schemas.wishlistProductParams }), controller.removeFromWishlist);

export const goldSchemeRoutes = Router()
  .use(authenticate)
  .get('/', controller.listGoldSchemes)
  .post('/', validate({ body: schemas.createGoldSchemeBody }), controller.createGoldScheme)
  .post(
    '/:id/installments',
    validate({ params: idParams, body: schemas.payInstallmentBody }),
    controller.payInstallment,
  );

export const supportTicketRoutes = Router()
  .use(authenticate)
  .get('/', validate({ query: schemas.listTicketsQuery }), controller.listTickets)
  .post('/', validate({ body: schemas.createTicketBody }), controller.createTicket)
  .patch('/:id', validate({ params: idParams, body: schemas.updateTicketBody }), controller.updateTicket);

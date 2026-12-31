import { Router } from 'express';
import { authenticate } from '../../middlewares/authMiddleware.js';
import { requirePermission } from '../../middlewares/permissionMiddleware.js';
import { validate } from '../../middlewares/validationMiddleware.js';
import * as controller from './payment.controller.js';
import { createRazorpayOrder, failRazorpayPayment, verifyRazorpayPayment } from './payment.validation.js';

export const paymentRoutes = Router()
  .get('/config', controller.getConfig)
  .post('/razorpay/test', authenticate, requirePermission('settings.manage'), controller.testRazorpayGateway)
  .post('/razorpay/order', authenticate, validate({ body: createRazorpayOrder }), controller.createRazorpayOrder)
  .post('/razorpay/verify', authenticate, validate({ body: verifyRazorpayPayment }), controller.verifyRazorpayPayment)
  .post('/razorpay/fail', authenticate, validate({ body: failRazorpayPayment }), controller.failRazorpayPayment);

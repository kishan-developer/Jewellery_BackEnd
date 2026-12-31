import { sendSuccess } from '../../utils/apiResponse.js';
import * as payments from './payment.service.js';

export const getConfig = async (req, res) => {
  const data = await payments.getPublicGatewayConfig();
  return sendSuccess(res, { message: 'Payment gateway configuration fetched.', data });
};

export const testRazorpayGateway = async (req, res) => {
  const data = await payments.testRazorpayGateway(req.body ?? {});
  return sendSuccess(res, { message: 'Razorpay credentials verified successfully.', data });
};

export const createRazorpayOrder = async (req, res) => {
  const data = await payments.createRazorpayOrder(req.valid.body, req.user);
  return sendSuccess(res, { message: 'Razorpay order initialized.', data });
};

export const verifyRazorpayPayment = async (req, res) => {
  const data = await payments.verifyRazorpayPayment(req.valid.body, req.user);
  return sendSuccess(res, { message: 'Payment verified and confirmed.', data });
};

export const failRazorpayPayment = async (req, res) => {
  const data = await payments.failRazorpayPayment(req.valid.body, req.user);
  return sendSuccess(res, { message: 'Payment failure recorded for order.', data });
};

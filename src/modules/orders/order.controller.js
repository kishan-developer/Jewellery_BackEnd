import { sendCreated, sendSuccess } from '../../utils/apiResponse.js';
import * as orders from './order.service.js';

export const list = async (req, res) => {
  const data = await orders.listOrders(req.valid.query, req.user);
  return sendSuccess(res, { message: 'Orders fetched successfully.', data });
};

export const get = async (req, res) => {
  const data = await orders.getOrder(req.valid.params.id, req.user);
  return sendSuccess(res, { message: 'Order details fetched successfully.', data });
};

export const create = async (req, res) => {
  const data = await orders.createOrder(req.valid.body, req.user);
  return sendCreated(res, `Order ${data.invoiceNumber} created successfully.`, data);
};

export const updateStatus = async (req, res) => {
  const data = await orders.updateOrderStatus(req.valid.params.id, req.valid.body, req.user);
  return sendSuccess(res, { message: `Order ${data.invoiceNumber} marked as ${data.status}.`, data });
};

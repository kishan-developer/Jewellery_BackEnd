import { z } from 'zod';
import { objectId, pageQuery } from '../../utils/schema.js';
import { ORDER_CHANNELS, ORDER_STATUSES, PAYMENT_METHODS, PAYMENT_STATUSES } from './order.model.js';

export const createOrder = z.object({
  channel: z.enum(ORDER_CHANNELS).optional(),
  paymentMethod: z.enum(PAYMENT_METHODS).optional(),
  paymentStatus: z.enum(['Paid', 'Pending', 'Failed']).optional(),
  customerName: z.string().trim().min(2).max(120),
  customerEmail: z.email().optional(),
  customerPhone: z.string().trim().min(6).max(24).optional(),
  customerCity: z.string().trim().min(2).max(80).optional(),
  shippingAddress: z.string().trim().max(400).optional(),
  branch: objectId.optional(),
  warehouse: objectId.optional(),
  couponCode: z.string().trim().toUpperCase().max(32).optional(),
  note: z.string().trim().max(300).optional(),
  items: z
    .array(
      z.object({
        product: objectId,
        quantity: z.number().int().min(1).max(50),
      }),
    )
    .min(1)
    .max(50),
});

export const updateOrderStatus = z.object({
  status: z.enum(ORDER_STATUSES),
  paymentStatus: z.enum(PAYMENT_STATUSES).optional(),
  note: z.string().trim().max(300).optional(),
});

export const listOrdersQuery = pageQuery.extend({
  status: z.enum(ORDER_STATUSES).optional(),
  paymentStatus: z.enum(PAYMENT_STATUSES).optional(),
  channel: z.enum(ORDER_CHANNELS).optional(),
  branch: objectId.optional(),
  q: z.string().trim().max(80).optional(),
});

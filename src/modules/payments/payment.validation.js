import { z } from 'zod';
import { objectId } from '../../utils/schema.js';

export const createRazorpayOrder = z.object({
  orderId: objectId,
});

export const verifyRazorpayPayment = z.object({
  orderId: objectId,
  razorpay_order_id: z.string().trim().min(4).max(120),
  razorpay_payment_id: z.string().trim().min(4).max(120),
  razorpay_signature: z.string().trim().min(16).max(256),
});

export const failRazorpayPayment = z.object({
  orderId: objectId,
  reason: z.string().trim().max(240).optional(),
});

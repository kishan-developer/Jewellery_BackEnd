import crypto from 'node:crypto';
import { can, branchFilter } from '../../middlewares/permissionMiddleware.js';
import { ApiError, notFound } from '../../utils/ApiError.js';
import { invalidateCache } from '../../utils/cache.js';
import { recordAudit } from '../audit/audit.service.js';
import { createNotification } from '../notifications/notification.service.js';
import { Order } from '../orders/order.model.js';
import { getRawStoreSettings } from '../settings/setting.service.js';

const RAZORPAY_API_BASE = 'https://api.razorpay.com/v1';

export async function resolveRazorpayCredentials() {
  const settings = await getRawStoreSettings().catch(() => null);
  const keyId = (settings?.razorpayKeyId || process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (settings?.razorpayKeySecret || process.env.RAZORPAY_KEY_SECRET || '').trim();
  return { keyId, keySecret };
}

export async function testRazorpayGateway(overrides = {}) {
  const resolved = await resolveRazorpayCredentials();
  const keyId = (overrides.keyId ?? resolved.keyId ?? '').trim();
  const keySecret = (overrides.keySecret?.trim() || resolved.keySecret || '').trim();

  if (!keyId || !keySecret) {
    throw new ApiError(400, 'Enter and save both Razorpay Key ID and Key Secret first.');
  }

  const authToken = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
  const rzpRes = await fetch(`${RAZORPAY_API_BASE}/orders?count=1`, {
    method: 'GET',
    headers: {
      Authorization: `Basic ${authToken}`,
      Accept: 'application/json',
      'User-Agent': 'DhammawatJewellers-Backend/1.0',
    },
    signal: AbortSignal.timeout(8000),
  });
  const rawBody = await rzpRes.text().catch(() => '');
  let rzpJson = {};
  try {
    rzpJson = rawBody ? JSON.parse(rawBody) : {};
  } catch {
    rzpJson = {};
  }
  if (!rzpRes.ok) {
    const rawReason =
      rzpJson?.error?.description ||
      rzpJson?.error?.reason ||
      (rawBody.includes('Access Denied') ? 'Razorpay returned Access Denied (403)' : '') ||
      'Razorpay rejected these API credentials.';
    const hint =
      rzpRes.status === 401 || rzpRes.status === 403 || /access denied/i.test(rawReason)
        ? ` (${rawReason} — Verify your Key ID/Secret in Razorpay Dashboard, or use rzp_test_... keys for localhost testing.)`
        : '';
    throw new ApiError(400, `${rawReason}${hint}`);
  }

  return {
    connected: true,
    mode: keyId.startsWith('rzp_live_') ? 'live' : 'test',
    keyId,
  };
}

export async function getPublicGatewayConfig() {
  const { keyId, keySecret } = await resolveRazorpayCredentials();
  const enabled = Boolean(keyId && keySecret);
  return {
    provider: 'razorpay',
    enabled,
    mode: enabled ? (keyId.startsWith('rzp_live_') ? 'live' : 'test') : null,
    keyId: enabled ? keyId : null,
    currency: 'INR',
  };
}

export function verifyRazorpaySignature({ razorpayOrderId, razorpayPaymentId, razorpaySignature, keySecret }) {
  if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature || !keySecret) return false;
  const payload = `${razorpayOrderId}|${razorpayPaymentId}`;
  const expected = crypto.createHmac('sha256', keySecret).update(payload).digest('hex');
  const expectedBuf = Buffer.from(expected, 'utf8');
  const actualBuf = Buffer.from(String(razorpaySignature).trim(), 'utf8');
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

async function findAuthorizedOrder(orderId, actor) {
  const isStaff = can(actor, 'orders.manage') || can(actor, 'orders.read');
  const filter = isStaff
    ? { _id: orderId, $or: [{ customer: actor._id }, branchFilter(actor)] }
    : { _id: orderId, customer: actor._id };
  const order = await Order.findOne(filter);
  if (!order) throw notFound('Order');
  return order;
}

export async function createRazorpayOrder({ orderId }, actor) {
  const { keyId, keySecret } = await resolveRazorpayCredentials();
  if (!keyId || !keySecret) {
    throw new ApiError(
      503,
      'Razorpay payment gateway is not configured yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to BackEnd/.env or Store Settings.',
    );
  }

  const order = await findAuthorizedOrder(orderId, actor);
  if (order.paymentStatus === 'Paid') {
    throw new ApiError(409, `Order ${order.invoiceNumber} is already paid.`);
  }
  if (order.status === 'Cancelled') {
    throw new ApiError(409, `Order ${order.invoiceNumber} is cancelled.`);
  }

  const amountPaise = Math.round(Number(order.grandTotal) * 100);
  if (!Number.isFinite(amountPaise) || amountPaise < 100) {
    throw new ApiError(422, 'Order amount must be at least ₹1.00 for Razorpay.');
  }

  const authToken = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
  const rzpRes = await fetch(`${RAZORPAY_API_BASE}/orders`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${authToken}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'User-Agent': 'DhammawatJewellers-Backend/1.0',
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency: 'INR',
      receipt: order.invoiceNumber,
      notes: {
        orderId: String(order._id),
        invoiceNumber: order.invoiceNumber,
        customerEmail: order.customerEmail || '',
      },
    }),
    signal: AbortSignal.timeout(10000),
  });

  const rawBody = await rzpRes.text().catch(() => '');
  let rzpJson = {};
  try {
    rzpJson = rawBody ? JSON.parse(rawBody) : {};
  } catch {
    rzpJson = {};
  }
  if (!rzpRes.ok || !rzpJson?.id) {
    const reason =
      rzpJson?.error?.description ||
      rzpJson?.error?.reason ||
      (rawBody.includes('Access Denied')
        ? 'Razorpay returned Access Denied (403). Check that your Razorpay Live API keys / merchant account are active, or switch to Test Mode keys (rzp_test_...) in Store Settings for localhost testing.'
        : 'Failed to initialize Razorpay order.');
    throw new ApiError(502, reason);
  }

  order.paymentMethod = 'Razorpay';
  order.paymentGateway = {
    provider: 'razorpay',
    razorpayOrderId: rzpJson.id,
  };
  await order.save();

  return {
    keyId,
    razorpayOrderId: rzpJson.id,
    amount: rzpJson.amount ?? amountPaise,
    currency: rzpJson.currency ?? 'INR',
    orderId: String(order._id),
    invoiceNumber: order.invoiceNumber,
  };
}

export async function verifyRazorpayPayment(
  { orderId, razorpay_order_id, razorpay_payment_id, razorpay_signature },
  actor,
) {
  const { keySecret } = await resolveRazorpayCredentials();
  if (!keySecret) {
    throw new ApiError(503, 'Razorpay secret key is not configured on the server.');
  }

  const order = await findAuthorizedOrder(orderId, actor);
  if (order.paymentGateway?.razorpayOrderId && order.paymentGateway.razorpayOrderId !== razorpay_order_id) {
    throw new ApiError(400, 'Razorpay order ID mismatch.');
  }

  const isValid = verifyRazorpaySignature({
    razorpayOrderId: razorpay_order_id,
    razorpayPaymentId: razorpay_payment_id,
    razorpaySignature: razorpay_signature,
    keySecret,
  });

  if (!isValid) {
    if (order.paymentStatus !== 'Paid') {
      order.paymentStatus = 'Failed';
      await order.save();
      invalidateCache('analytics:');
    }
    throw new ApiError(400, 'Invalid Razorpay payment signature.');
  }

  const alreadyPaid = order.paymentStatus === 'Paid';
  order.paymentMethod = 'Razorpay';
  order.paymentStatus = 'Paid';
  order.paymentGateway = {
    provider: 'razorpay',
    razorpayOrderId: razorpay_order_id,
    razorpayPaymentId: razorpay_payment_id,
    razorpaySignature: razorpay_signature,
    verifiedAt: new Date(),
  };
  await order.save();

  if (!alreadyPaid) {
    invalidateCache('analytics:');
    await createNotification({
      title: `Payment received · ${order.invoiceNumber}`,
      detail: `₹${Number(order.grandTotal).toLocaleString('en-IN')} via Razorpay (${razorpay_payment_id})`,
      category: 'Payment',
      branch: order.branch ?? null,
    }).catch(() => {});
    await recordAudit({
      actor,
      action: 'payment.razorpay.verify',
      entity: 'order',
      entityId: order._id,
      after: {
        invoiceNumber: order.invoiceNumber,
        paymentStatus: order.paymentStatus,
        razorpayOrderId: razorpay_order_id,
        razorpayPaymentId: razorpay_payment_id,
      },
    }).catch(() => {});
  }

  return {
    verified: true,
    order,
  };
}

export async function failRazorpayPayment({ orderId, reason }, actor) {
  const order = await findAuthorizedOrder(orderId, actor);
  if (order.paymentStatus === 'Paid') {
    return { updated: false, order };
  }

  order.paymentStatus = 'Failed';
  if (reason?.trim()) {
    order.note = order.note
      ? `${order.note} · Payment failed: ${reason.trim()}`.slice(0, 300)
      : `Payment failed: ${reason.trim()}`.slice(0, 300);
  }
  await order.save();
  invalidateCache('analytics:');

  await createNotification({
    title: `Payment failed · ${order.invoiceNumber}`,
    detail: `₹${Number(order.grandTotal).toLocaleString('en-IN')} · ${reason?.trim() || 'Razorpay payment unsuccessful'}`,
    category: 'Payment',
    branch: order.branch ?? null,
  }).catch(() => {});

  await recordAudit({
    actor,
    action: 'payment.razorpay.fail',
    entity: 'order',
    entityId: order._id,
    after: {
      invoiceNumber: order.invoiceNumber,
      paymentStatus: order.paymentStatus,
      reason: reason?.trim() || '',
    },
  }).catch(() => {});

  return { updated: true, order };
}

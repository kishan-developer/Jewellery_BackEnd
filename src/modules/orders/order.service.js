import crypto from 'node:crypto';
import { assertBranchAccess, branchFilter, can } from '../../middlewares/permissionMiddleware.js';
import { ApiError, notFound } from '../../utils/ApiError.js';
import { invalidateCache } from '../../utils/cache.js';
import { calculatePrice, round2 } from '../../utils/pricing.js';
import { escapeRegex, paginate } from '../../utils/schema.js';
import { withTransaction } from '../../utils/transaction.js';
import { recordAudit } from '../audit/audit.service.js';
import { Stock } from '../inventory/stock.model.js';
import { StockMovement } from '../inventory/stockMovement.model.js';
import { Warehouse } from '../inventory/warehouse.model.js';
import { currentCaratRates, currentRates } from '../metalRates/metalRate.service.js';
import { createNotification } from '../notifications/notification.service.js';
import { Offer } from '../offers/offer.model.js';
import { validateAndCalculateOffer } from '../offers/offer.service.js';
import { Product } from '../products/product.model.js';
import { getSettings } from '../settings/setting.service.js';
import { Order } from './order.model.js';

const ALLOWED_TRANSITIONS = {
  Processing: ['Shipped', 'Delivered', 'Cancelled'],
  Shipped: ['Delivered', 'Returned'],
  Delivered: ['Returned'],
  Returned: [],
  Cancelled: [],
};

function mergeOrderItems(items) {
  const byProduct = new Map();
  for (const item of items) {
    const key = String(item.product);
    byProduct.set(key, (byProduct.get(key) ?? 0) + item.quantity);
  }
  return [...byProduct.entries()].map(([product, quantity]) => ({ product, quantity }));
}

export async function listOrders({ status, paymentStatus, channel, branch, q, ...page }, user) {
  const isStaff = can(user, 'orders.read');
  const search = q && new RegExp(escapeRegex(q), 'i');

  const filter = {
    ...(isStaff ? branchFilter(user) : { customer: user._id }),
    ...(isStaff && branch && { branch }),
    ...(status && { status }),
    ...(paymentStatus && { paymentStatus }),
    ...(channel && { channel }),
    ...(search && { $or: [{ invoiceNumber: search }, { customerName: search }, { customerPhone: search }] }),
  };

  return paginate(Order, filter, page, {
    sort: { createdAt: -1 },
    populate: [{ path: 'branch', select: 'name code' }],
    lean: true,
  });
}

export async function getOrder(id, user) {
  const isStaff = can(user, 'orders.read');
  const filter = isStaff ? { _id: id, ...branchFilter(user) } : { _id: id, customer: user._id };
  const order = await Order.findOne(filter)
    .populate([
      { path: 'branch', select: 'name code' },
      { path: 'warehouse', select: 'name code' },
    ])
    .lean();
  if (!order) throw notFound('Order');
  return order;
}

export async function createOrder(data, actor) {
  const isOrderManager = can(actor, 'orders.manage');

  // Strict role separation: customers can only place online orders and cannot spoof warehouse/branch/Paid status.
  if (!isOrderManager) {
    if (data.warehouse || data.branch) throw new ApiError(403, 'Customers cannot assign internal branches or warehouses.');
  }

  const mergedItems = mergeOrderItems(data.items);
  const [rates, caratRates, settings] = await Promise.all([currentRates(), currentCaratRates(), getSettings()]);
  const invoiceSuffix = `${Date.now().toString().slice(-6)}${crypto.randomInt(10, 99)}`;
  const invoiceNumber = `${settings.invoicePrefix || 'DJ-'}${invoiceSuffix}`;

  const order = await withTransaction(async (session) => {
    let warehouseDoc = null;
    if (isOrderManager && data.warehouse) {
      warehouseDoc = await Warehouse.findOne({ _id: data.warehouse, isActive: true }).session(session);
      if (!warehouseDoc) throw new ApiError(422, 'Unknown warehouse');
      assertBranchAccess(actor, warehouseDoc.branch);
    }

    const branchId = isOrderManager ? (warehouseDoc?.branch ?? data.branch ?? actor.branch ?? null) : null;
    if (isOrderManager && branchId) {
      assertBranchAccess(actor, branchId);
    }

    const lines = [];
    let subtotal = 0;
    let gstTotal = 0;
    let grandTotal = 0;

    for (const item of mergedItems) {
      const product = await Product.findOne({ _id: item.product, deletedAt: null, isActive: true }).session(session);
      if (!product) throw new ApiError(422, `Product ${item.product} is unavailable`);
      if (product.trackingType === 'piece' && item.quantity > 1) {
        throw new ApiError(409, `${product.name} is a unique single-piece item and can only be ordered with quantity 1.`);
      }

      const baseRate =
        rates.find((r) => r.metal === product.metalType)?.ratePerGram ??
        (product.metalType === 'gold' ? caratRates.perGram[24] : null);

      if (!baseRate && product.sellingPrice == null) {
        throw new ApiError(422, `No active metal rate configured for ${product.metalType}`);
      }

      const price = calculatePrice(
        product,
        baseRate ?? 0,
        product.metalType === 'gold' ? caratRates.perGram : null,
      );

      if (warehouseDoc) {
        const stock = await Stock.findOneAndUpdate(
          { product: product._id, warehouse: warehouseDoc._id, quantity: { $gte: item.quantity } },
          { $inc: { quantity: -item.quantity } },
          { returnDocument: 'after', session },
        );
        if (!stock) throw new ApiError(409, `Insufficient stock for ${product.name}`);

        await StockMovement.create(
          [
            {
              product: product._id,
              warehouse: warehouseDoc._id,
              branch: warehouseDoc.branch,
              type: 'out',
              quantity: -item.quantity,
              balanceAfter: stock.quantity,
              reference: invoiceNumber,
              reason: `Order ${invoiceNumber}`,
              performedBy: actor._id,
            },
          ],
          { session },
        );
      }

      const lineTaxable = round2(price.taxableAmount * item.quantity);
      const lineGst = round2(price.gst * item.quantity);
      const lineTotal = round2(price.total * item.quantity);

      subtotal = round2(subtotal + lineTaxable);
      gstTotal = round2(gstTotal + lineGst);
      grandTotal = round2(grandTotal + lineTotal);

      lines.push({
        product: product._id,
        name: product.name,
        sku: product.sku,
        metalType: product.metalType,
        purity: product.purity,
        netWeight: product.netWeight,
        quantity: item.quantity,
        ratePerGram: price.ratePerGram,
        metalValue: price.metalValue,
        makingCharges: price.makingCharges,
        stoneCharges: price.stoneCharges,
        taxableAmount: price.taxableAmount,
        gstRate: price.gstRate,
        gst: price.gst,
        unitTotal: price.total,
        lineTotal,
      });
    }

    let discountTotal = 0;
    let appliedOfferId = null;
    let appliedCouponCode = null;
    const rawCoupon = typeof data.couponCode === 'string' ? data.couponCode.trim().toUpperCase() : '';
    if (rawCoupon) {
      const validated = await validateAndCalculateOffer({
        code: rawCoupon,
        items: lines.map((line) => ({
          productId: String(line.product),
          unitPrice: line.unitTotal,
          quantity: line.quantity,
        })),
      });
      discountTotal = Math.min(validated.discountAmount, grandTotal);
      appliedOfferId = validated.offer._id;
      appliedCouponCode = validated.code;
      grandTotal = Math.max(0, round2(grandTotal - discountTotal));
      await Offer.updateOne({ _id: appliedOfferId }, { $inc: { usedCount: 1 } }, { session });
    }

    const isRazorpayPending = data.paymentMethod === 'Razorpay' && !data.paymentStatus;
    const [created] = await Order.create(
      [
        {
          invoiceNumber,
          channel: 'online',
          status: 'Processing',
          paymentMethod: data.paymentMethod ?? 'UPI',
          paymentStatus: isRazorpayPending ? 'Pending' : isOrderManager ? (data.paymentStatus ?? 'Paid') : 'Pending',
          customer: isOrderManager && (data.warehouse || data.branch) ? null : actor._id,
          customerName: data.customerName,
          customerEmail: data.customerEmail ?? actor.email,
          customerPhone: data.customerPhone ?? actor.phone,
          customerCity: data.customerCity ?? '',
          shippingAddress: data.shippingAddress,
          branch: branchId,
          warehouse: warehouseDoc?._id ?? null,
          lines,
          subtotal,
          gstTotal,
          discountTotal,
          couponCode: appliedCouponCode,
          offerId: appliedOfferId,
          grandTotal,
          note: data.note,
          createdBy: actor._id,
        },
      ],
      { session },
    );

    await createNotification(
      {
        title: `New order ${created.invoiceNumber}`,
        detail: `₹${created.grandTotal.toLocaleString('en-IN')} · ${created.customerName}`,
        category: 'Sales',
        branch: branchId,
      },
      session,
    );

    return created;
  });

  invalidateCache('analytics:');
  await recordAudit({
    actor,
    action: 'order.create',
    entity: 'order',
    entityId: order._id,
    after: { invoiceNumber: order.invoiceNumber, grandTotal: order.grandTotal, channel: order.channel },
  });

  return order;
}

export async function updateOrderStatus(id, data, actor) {
  const result = await withTransaction(async (session) => {
    const order = await Order.findOne({ _id: id, ...branchFilter(actor) }).session(session);
    if (!order) throw notFound('Order');

    const before = { status: order.status, paymentStatus: order.paymentStatus };
    const allowed = ALLOWED_TRANSITIONS[order.status] ?? [];
    if (data.status !== order.status && !allowed.includes(data.status)) {
      throw new ApiError(409, `Cannot change order status from ${order.status} to ${data.status}.`);
    }

    const shouldRestoreStock =
      order.warehouse &&
      order.status !== data.status &&
      (data.status === 'Cancelled' || data.status === 'Returned');

    if (shouldRestoreStock) {
      for (const line of order.lines) {
        const stock = await Stock.findOneAndUpdate(
          { product: line.product, warehouse: order.warehouse },
          { $inc: { quantity: line.quantity }, $setOnInsert: { branch: order.branch } },
          { upsert: true, returnDocument: 'after', session },
        );
        await StockMovement.create(
          [
            {
              product: line.product,
              warehouse: order.warehouse,
              branch: order.branch,
              type: 'in',
              quantity: line.quantity,
              balanceAfter: stock.quantity,
              reference: order.invoiceNumber,
              reason: `Order ${order.invoiceNumber} ${data.status}`,
              performedBy: actor._id,
            },
          ],
          { session },
        );
      }
      if (order.paymentStatus === 'Paid' && !data.paymentStatus) {
        order.paymentStatus = 'Refunded';
      }
    }

    order.status = data.status;
    if (data.paymentStatus) order.paymentStatus = data.paymentStatus;
    if (data.note !== undefined) order.note = data.note;
    await order.save({ session });

    await recordAudit(
      {
        actor,
        action: 'order.status-update',
        entity: 'order',
        entityId: order._id,
        branch: order.branch,
        before,
        after: { status: order.status, paymentStatus: order.paymentStatus, stockRestored: Boolean(shouldRestoreStock) },
      },
      session,
    );

    return order;
  });

  invalidateCache('analytics:');
  return result;
}

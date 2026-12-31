import { branchFilter } from '../../middlewares/permissionMiddleware.js';
import { remember } from '../../utils/cache.js';
import { round2 } from '../../utils/pricing.js';
import { Branch } from '../branches/branch.model.js';
import { Stock } from '../inventory/stock.model.js';
import { currentCaratRates } from '../metalRates/metalRate.service.js';
import { Notification } from '../notifications/notification.model.js';
import { Order } from '../orders/order.model.js';
import { Product } from '../products/product.model.js';
import { Role } from '../roles/role.model.js';
import { getSettings } from '../settings/setting.service.js';
import { User } from '../users/user.model.js';

// Only active, non-cancelled, non-returned orders with successful Paid payment count toward revenue
const paidMatch = { status: { $nin: ['Cancelled', 'Returned'] }, paymentStatus: 'Paid' };

export async function getOverviewAnalytics(user) {
  const scope = branchFilter(user);
  const cacheKey = `analytics:overview:${scope.branch ?? 'all'}`;

  return remember(cacheKey, 30_000, async () => {
    const settings = await getSettings();
    const lowStockThreshold = settings.lowStockThreshold ?? 3;
    const roles = await Role.find({ name: { $in: ['admin', 'manager', 'customer'] } })
      .select('_id name')
      .lean();
    const staffRoleIds = roles.filter((r) => r.name === 'admin' || r.name === 'manager').map((r) => r._id);
    const customerRoleIds = roles.filter((r) => r.name === 'customer').map((r) => r._id);

    const [
      orderAgg,
      allOrderStatusAgg,
      failedOrderAgg,
      recentOrders,
      failedOrders,
      totalProducts,
      activeBranches,
      activeUsers,
      activeStaff,
      activeCustomers,
      lowStockCount,
      unreadNotifications,
      caratRates,
    ] = await Promise.all([
      Order.aggregate([
        { $match: { ...scope, ...paidMatch } },
        {
          $facet: {
            totals: [
              {
                $group: {
                  _id: null,
                  revenue: { $sum: '$grandTotal' },
                  gstCollected: { $sum: '$gstTotal' },
                  orders: { $sum: 1 },
                },
              },
            ],
            monthly: [
              {
                $group: {
                  _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
                  revenue: { $sum: '$grandTotal' },
                  orders: { $sum: 1 },
                },
              },
              { $sort: { _id: 1 } },
              { $limit: 12 },
            ],
            topProducts: [
              { $unwind: '$lines' },
              {
                $group: {
                  _id: '$lines.product',
                  name: { $first: '$lines.name' },
                  sku: { $first: '$lines.sku' },
                  units: { $sum: '$lines.quantity' },
                  revenue: { $sum: '$lines.lineTotal' },
                },
              },
              { $sort: { revenue: -1 } },
              { $limit: 5 },
            ],
            byCategory: [
              { $unwind: '$lines' },
              {
                $lookup: {
                  from: 'products',
                  localField: 'lines.product',
                  foreignField: '_id',
                  as: 'productDoc',
                },
              },
              { $unwind: { path: '$productDoc', preserveNullAndEmptyArrays: true } },
              {
                $lookup: {
                  from: 'categories',
                  localField: 'productDoc.category',
                  foreignField: '_id',
                  as: 'categoryDoc',
                },
              },
              { $unwind: { path: '$categoryDoc', preserveNullAndEmptyArrays: true } },
              {
                $group: {
                  _id: { $ifNull: ['$categoryDoc.name', 'Jewellery'] },
                  revenue: { $sum: '$lines.lineTotal' },
                  units: { $sum: '$lines.quantity' },
                },
              },
              { $sort: { revenue: -1 } },
              { $limit: 8 },
            ],
            byCity: [
              {
                $group: {
                  _id: { $ifNull: ['$customerCity', 'Other'] },
                  revenue: { $sum: '$grandTotal' },
                  orders: { $sum: 1 },
                },
              },
              { $sort: { revenue: -1 } },
              { $limit: 8 },
            ],
            byChannel: [
              {
                $group: {
                  _id: '$channel',
                  orders: { $sum: 1 },
                  revenue: { $sum: '$grandTotal' },
                },
              },
            ],
            byPaymentMethod: [
              {
                $group: {
                  _id: { $ifNull: ['$paymentMethod', 'Razorpay'] },
                  orders: { $sum: 1 },
                  revenue: { $sum: '$grandTotal' },
                },
              },
              { $sort: { revenue: -1 } },
            ],
          },
        },
      ]),
      Order.aggregate([
        { $match: scope },
        { $group: { _id: '$status', count: { $sum: 1 }, revenue: { $sum: '$grandTotal' } } },
      ]),
      Order.aggregate([
        { $match: { ...scope, paymentStatus: { $in: ['Failed', 'Pending'] } } },
        { $group: { _id: null, count: { $sum: 1 }, amount: { $sum: '$grandTotal' } } },
      ]),
      Order.find(scope)
        .sort({ createdAt: -1 })
        .limit(8)
        .select('invoiceNumber customerName customerCity grandTotal status paymentStatus channel paymentMethod createdAt')
        .lean(),
      Order.find({ ...scope, paymentStatus: { $in: ['Failed', 'Pending'] } })
        .sort({ createdAt: -1 })
        .limit(12)
        .select('invoiceNumber customerName customerPhone customerEmail customerCity grandTotal status paymentStatus channel paymentMethod note createdAt')
        .lean(),
      Product.countDocuments({ deletedAt: null, isActive: true }),
      Branch.countDocuments({ isActive: true }),
      User.countDocuments({ deletedAt: null, isActive: true }),
      staffRoleIds.length
        ? User.countDocuments({ deletedAt: null, isActive: true, role: { $in: staffRoleIds } })
        : 0,
      customerRoleIds.length
        ? User.countDocuments({ deletedAt: null, isActive: true, role: { $in: customerRoleIds } })
        : 0,
      Stock.countDocuments({ ...scope, quantity: { $lte: lowStockThreshold } }),
      Notification.countDocuments({ unread: true }),
      currentCaratRates(),
    ]);

    const facet = orderAgg[0] ?? {};
    const summary = facet.totals?.[0] ?? { revenue: 0, gstCollected: 0, orders: 0 };
    const failedSummary = failedOrderAgg[0] ?? { count: 0, amount: 0 };
    const allOrdersCount = allOrderStatusAgg.reduce((sum, s) => sum + Number(s.count ?? 0), 0);

    return {
      totals: {
        revenue: round2(summary.revenue),
        gstCollected: round2(summary.gstCollected),
        orders: summary.orders,
        allOrdersCount,
        averageOrder: summary.orders ? round2(summary.revenue / summary.orders) : 0,
        failedOrdersCount: Number(failedSummary.count ?? 0),
        failedOrdersAmount: round2(failedSummary.amount ?? 0),
      },
      operations: {
        totalProducts,
        activeBranches,
        activeUsers,
        activeStaff,
        activeCustomers,
        lowStockCount,
        unreadNotifications,
      },
      goldRates: caratRates,
      monthly: (facet.monthly ?? []).map((m) => ({ month: m._id, revenue: round2(m.revenue), orders: m.orders })),
      topProducts: facet.topProducts ?? [],
      byCategory: (facet.byCategory ?? []).map((c) => ({
        label: String(c._id || 'Jewellery'),
        value: round2(c.revenue),
        units: Number(c.units ?? 0),
      })),
      byCity: (facet.byCity ?? []).map((c) => ({
        label: String(c._id || 'Other'),
        value: round2(c.revenue),
        orders: Number(c.orders ?? 0),
      })),
      byStatus: allOrderStatusAgg.map((s) => ({
        label: String(s._id || 'Processing'),
        value: Number(s.count ?? 0),
        revenue: round2(s.revenue),
      })),
      byPaymentMethod: (facet.byPaymentMethod ?? []).map((p) => ({
        label: String(p._id || 'Other'),
        value: round2(p.revenue),
        orders: Number(p.orders ?? 0),
      })),
      byChannel: facet.byChannel ?? [],
      recentOrders,
      failedOrders,
    };
  });
}

export async function getCustomerAnalytics(user) {
  const scope = branchFilter(user);
  return remember(`analytics:customers:${scope.branch ?? 'all'}`, 30_000, async () => {
    const [result] = await Order.aggregate([
      { $match: { ...scope, ...paidMatch } },
      {
        $facet: {
          byCustomer: [
            {
              $group: {
                _id: { name: '$customerName', phone: '$customerPhone' },
                name: { $first: '$customerName' },
                city: { $first: '$customerCity' },
                orders: { $sum: 1 },
                spent: { $sum: '$grandTotal' },
                lastOrderAt: { $max: '$createdAt' },
              },
            },
            { $sort: { spent: -1 } },
            { $limit: 50 },
          ],
          byCity: [
            {
              $group: {
                _id: '$customerCity',
                revenue: { $sum: '$grandTotal' },
                orders: { $sum: 1 },
              },
            },
            { $sort: { revenue: -1 } },
            { $limit: 12 },
          ],
        },
      },
    ]);

    const customers = result?.byCustomer ?? [];
    const repeatBuyers = customers.filter((c) => c.orders > 1).length;

    return {
      totalCustomers: customers.length,
      repeatBuyers,
      repeatRate: customers.length ? round2(repeatBuyers / customers.length) : 0,
      customers,
      cities: (result?.byCity ?? []).map((c) => ({ city: c._id || 'Unknown', revenue: round2(c.revenue), orders: c.orders })),
    };
  });
}

export async function getSalesReport(user) {
  const scope = branchFilter(user);
  return remember(`analytics:sales:${scope.branch ?? 'all'}`, 30_000, async () => {
    const [result] = await Order.aggregate([
      { $match: scope },
      {
        $facet: {
          byStatus: [{ $group: { _id: '$status', count: { $sum: 1 }, total: { $sum: '$grandTotal' } } }],
          byPayment: [
            { $match: paidMatch },
            { $group: { _id: '$paymentMethod', count: { $sum: 1 }, total: { $sum: '$grandTotal' } } },
          ],
          gstSummary: [
            { $match: paidMatch },
            {
              $group: {
                _id: null,
                taxableTurnover: { $sum: '$subtotal' },
                totalGst: { $sum: '$gstTotal' },
                grossSales: { $sum: '$grandTotal' },
              },
            },
          ],
        },
      },
    ]);

    const gst = result?.gstSummary?.[0] ?? { taxableTurnover: 0, totalGst: 0, grossSales: 0 };
    const halfGst = round2(gst.totalGst / 2);

    return {
      byStatus: result?.byStatus ?? [],
      byPayment: result?.byPayment ?? [],
      gst: {
        taxableTurnover: round2(gst.taxableTurnover),
        cgst: halfGst,
        sgst: round2(gst.totalGst - halfGst),
        totalGst: round2(gst.totalGst),
        grossSales: round2(gst.grossSales),
      },
    };
  });
}

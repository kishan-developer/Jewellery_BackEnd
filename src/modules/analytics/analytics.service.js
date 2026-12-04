import { branchFilter } from '../../middlewares/permissionMiddleware.js';
import { remember } from '../../utils/cache.js';
import { round2 } from '../../utils/pricing.js';
import { Branch } from '../branches/branch.model.js';
import { Stock } from '../inventory/stock.model.js';
import { currentCaratRates } from '../metalRates/metalRate.service.js';
import { Notification } from '../notifications/notification.model.js';
import { Order } from '../orders/order.model.js';
import { Product } from '../products/product.model.js';
import { getSettings } from '../settings/setting.service.js';
import { User } from '../users/user.model.js';

const paidMatch = { status: { $nin: ['Cancelled', 'Returned'] } };

export async function getOverviewAnalytics(user) {
  const scope = branchFilter(user);
  const cacheKey = `analytics:overview:${scope.branch ?? 'all'}`;

  return remember(cacheKey, 30_000, async () => {
    const settings = await getSettings();
    const lowStockThreshold = settings.lowStockThreshold ?? 3;

    const [
      orderAgg,
      recentOrders,
      totalProducts,
      activeBranches,
      activeUsers,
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
            byChannel: [
              {
                $group: {
                  _id: '$channel',
                  orders: { $sum: 1 },
                  revenue: { $sum: '$grandTotal' },
                },
              },
            ],
          },
        },
      ]),
      Order.find(scope)
        .sort({ createdAt: -1 })
        .limit(6)
        .select('invoiceNumber customerName customerCity grandTotal status channel paymentMethod createdAt')
        .lean(),
      Product.countDocuments({ deletedAt: null, isActive: true }),
      Branch.countDocuments({ isActive: true }),
      User.countDocuments({ deletedAt: null, isActive: true }),
      Stock.countDocuments({ ...scope, quantity: { $lte: lowStockThreshold } }),
      Notification.countDocuments({ unread: true }),
      currentCaratRates(),
    ]);

    const facet = orderAgg[0] ?? {};
    const summary = facet.totals?.[0] ?? { revenue: 0, gstCollected: 0, orders: 0 };

    return {
      totals: {
        revenue: round2(summary.revenue),
        gstCollected: round2(summary.gstCollected),
        orders: summary.orders,
        averageOrder: summary.orders ? round2(summary.revenue / summary.orders) : 0,
      },
      operations: {
        totalProducts,
        activeBranches,
        activeUsers,
        lowStockCount,
        unreadNotifications,
      },
      goldRates: caratRates,
      monthly: (facet.monthly ?? []).map((m) => ({ month: m._id, revenue: round2(m.revenue), orders: m.orders })),
      topProducts: facet.topProducts ?? [],
      byChannel: facet.byChannel ?? [],
      recentOrders,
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

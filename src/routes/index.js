import { Router } from 'express';
import mongoose from 'mongoose';
import { analyticsRoutes } from '../modules/analytics/analytics.routes.js';
import { auditRoutes } from '../modules/audit/audit.routes.js';
import { authRoutes } from '../modules/auth/auth.routes.js';
import { bannerRoutes } from '../modules/banners/banner.routes.js';
import { branchRoutes } from '../modules/branches/branch.routes.js';
import { categoryRoutes } from '../modules/categories/category.routes.js';
import { collectionRoutes } from '../modules/collections/collection.routes.js';
import { addressRoutes, goldSchemeRoutes, supportTicketRoutes, wishlistRoutes } from '../modules/customer/customer.routes.js';
import { bankAccountRoutes, cashBookRoutes, expenseRoutes, financeRoutes } from '../modules/finance/finance.routes.js';
import { inventoryRoutes, warehouseRoutes } from '../modules/inventory/inventory.routes.js';
import { metalRateRoutes } from '../modules/metalRates/metalRate.routes.js';
import { notificationRoutes } from '../modules/notifications/notification.routes.js';
import { offerRoutes } from '../modules/offers/offer.routes.js';
import { orderRoutes } from '../modules/orders/order.routes.js';
import { paymentRoutes } from '../modules/payments/payment.routes.js';
import { purchaseRoutes, supplierRoutes } from '../modules/procurement/procurement.routes.js';
import { productRoutes } from '../modules/products/product.routes.js';
import { reviewRoutes } from '../modules/reviews/review.routes.js';
import { permissionRoutes, roleRoutes } from '../modules/roles/role.routes.js';
import { settingRoutes } from '../modules/settings/setting.routes.js';
import { uploadRoutes } from '../modules/uploads/upload.routes.js';
import { userRoutes } from '../modules/users/user.routes.js';
import { customRequestRoutes, exchangeRoutes, repairRoutes } from '../modules/workshop/workshop.routes.js';

const apiStatus = () => ({
  success: true,
  status: 'ok',
  message: 'Welcome to the Jwelley API v1',
  db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
  uptimeSeconds: Math.round(process.uptime()),
  timestamp: new Date().toISOString(),
});

export const apiRoutes = Router()
  .get('/', (req, res) => res.json(apiStatus()))
  .get('/health', (req, res) => res.json(apiStatus()))
  .use('/auth', authRoutes)
  .use('/users', userRoutes)
  .use('/roles', roleRoutes)
  .use('/permissions', permissionRoutes)
  .use('/branches', branchRoutes)
  .use('/categories', categoryRoutes)
  .use('/collections', collectionRoutes)
  .use('/products', productRoutes)
  .use('/reviews', reviewRoutes)
  .use('/metal-rates', metalRateRoutes)
  .use('/warehouses', warehouseRoutes)
  .use('/inventory', inventoryRoutes)
  .use('/banners', bannerRoutes)
  .use('/offers', offerRoutes)
  .use('/uploads', uploadRoutes)
  .use('/orders', orderRoutes)
  .use('/payments', paymentRoutes)
  .use('/suppliers', supplierRoutes)
  .use('/purchases', purchaseRoutes)
  .use('/repairs', repairRoutes)
  .use('/exchanges', exchangeRoutes)
  .use('/custom-requests', customRequestRoutes)
  .use('/expenses', expenseRoutes)
  .use('/cash-book', cashBookRoutes)
  .use('/bank-accounts', bankAccountRoutes)
  .use('/finance', financeRoutes)
  .use('/addresses', addressRoutes)
  .use('/wishlist', wishlistRoutes)
  .use('/gold-schemes', goldSchemeRoutes)
  .use('/support-tickets', supportTicketRoutes)
  .use('/analytics', analyticsRoutes)
  .use('/notifications', notificationRoutes)
  .use('/settings', settingRoutes)
  .use('/audit-logs', auditRoutes);

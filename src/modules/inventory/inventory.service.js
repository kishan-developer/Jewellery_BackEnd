import { Types } from 'mongoose';
import { assertBranchAccess, branchFilter, can } from '../../middlewares/permissionMiddleware.js';
import { ApiError, notFound } from '../../utils/ApiError.js';
import { invalidateCache } from '../../utils/cache.js';
import { paginate } from '../../utils/schema.js';
import { withTransaction } from '../../utils/transaction.js';
import { recordAudit } from '../audit/audit.service.js';
import { Branch } from '../branches/branch.model.js';
import { ensureAndSyncPrimaryLocation } from '../branches/branchStoreSync.js';
import { Product } from '../products/product.model.js';
import { getSettings } from '../settings/setting.service.js';
import { Stock } from './stock.model.js';
import { StockMovement } from './stockMovement.model.js';
import { Warehouse } from './warehouse.model.js';

const populate = [
  { path: 'product', select: 'name sku barcode trackingType' },
  { path: 'warehouse', select: 'name code' },
];

export async function listWarehouses(user) {
  if (can(user, 'branches.access-all') || !user?.branch) {
    const store = await getSettings().catch(() => null);
    await ensureAndSyncPrimaryLocation(store).catch(() => {});
  }
  return Warehouse.find(branchFilter(user)).sort({ name: 1 });
}

export async function createWarehouse(data, user) {
  assertBranchAccess(user, data.branch);
  if (!(await Branch.exists({ _id: data.branch }))) throw new ApiError(422, 'Unknown branch');
  return Warehouse.create(data);
}

export async function updateWarehouse(id, data, user) {
  const warehouse = await Warehouse.findOneAndUpdate({ _id: id, ...branchFilter(user) }, data, {
    returnDocument: 'after',
    runValidators: true,
  });
  if (!warehouse) throw notFound('Warehouse');
  return warehouse;
}

async function findProduct(id, session) {
  const product = await Product.findOne({ _id: id, deletedAt: null }).session(session);
  if (!product) throw new ApiError(422, 'Unknown product');
  return product;
}

async function findWarehouse(id, session) {
  const warehouse = await Warehouse.findOne({ _id: id, isActive: true }).session(session);
  if (!warehouse) throw new ApiError(422, 'Unknown warehouse');
  return warehouse;
}

async function increase(session, product, warehouse, quantity) {
  if (product.trackingType === 'piece') {
    // Writing to the product makes two concurrent stock-ins of the same piece conflict, so only one can commit.
    await Product.updateOne({ _id: product._id }, { $inc: { stockRevision: 1 } }, { session });
    const alreadyInStock = await Stock.exists({ product: product._id, quantity: { $gt: 0 } }).session(session);
    if (quantity !== 1 || alreadyInStock) {
      throw new ApiError(409, 'This product is a single piece and can only be in stock once');
    }
  }
  return Stock.findOneAndUpdate(
    { product: product._id, warehouse: warehouse._id },
    { $inc: { quantity }, $setOnInsert: { branch: warehouse.branch } },
    { upsert: true, returnDocument: 'after', session },
  );
}

// The quantity check and the decrement are one atomic update, so stock can never go below zero.
async function decrease(session, product, warehouse, quantity) {
  const stock = await Stock.findOneAndUpdate(
    { product: product._id, warehouse: warehouse._id, quantity: { $gte: quantity } },
    { $inc: { quantity: -quantity } },
    { returnDocument: 'after', session },
  );
  if (!stock) throw new ApiError(409, 'Insufficient stock');
  return stock;
}

async function record(session, user, stock, type, quantity, details) {
  const [movement] = await StockMovement.create(
    [
      {
        product: stock.product,
        warehouse: stock.warehouse,
        branch: stock.branch,
        type,
        quantity,
        balanceAfter: stock.quantity,
        performedBy: user._id,
        ...details,
      },
    ],
    { session },
  );
  return movement;
}

const change = (type, apply, sign) => async (data, user) => {
  const result = await withTransaction(async (session) => {
    const product = await findProduct(data.product, session);
    const warehouse = await findWarehouse(data.warehouse, session);
    assertBranchAccess(user, warehouse.branch);
    const stock = await apply(session, product, warehouse, data.quantity);
    const movement = await record(session, user, stock, type, sign * data.quantity, {
      reason: data.reason,
      reference: data.reference,
    });
    return { stock, movement };
  });
  invalidateCache('analytics:');
  return result;
};

export const stockIn = change('in', increase, 1);
export const stockOut = change('out', decrease, -1);

export const adjustStock = async (data, user) => {
  const result = await withTransaction(async (session) => {
    const product = await findProduct(data.product, session);
    const warehouse = await findWarehouse(data.warehouse, session);
    assertBranchAccess(user, warehouse.branch);

    const existing = await Stock.findOne({ product: product._id, warehouse: warehouse._id }).session(session);
    const before = existing?.quantity ?? 0;
    const delta = data.quantity - before;
    if (delta === 0) throw new ApiError(409, 'Stock is already at this quantity');

    const stock = await (delta > 0 ? increase : decrease)(session, product, warehouse, Math.abs(delta));
    const movement = await record(session, user, stock, 'adjustment', delta, { reason: data.reason });
    await recordAudit(
      {
        actor: user,
        action: 'stock.adjust',
        entity: 'stock',
        entityId: stock._id,
        branch: stock.branch,
        before: { quantity: before },
        after: { quantity: stock.quantity, reason: data.reason },
      },
      session,
    );
    return { stock, movement };
  });
  invalidateCache('analytics:');
  return result;
};

export const transferStock = async (data, user) => {
  const result = await withTransaction(async (session) => {
    if (data.fromWarehouse === data.toWarehouse) throw new ApiError(422, 'Choose two different warehouses');
    const product = await findProduct(data.product, session);
    const from = await findWarehouse(data.fromWarehouse, session);
    const to = await findWarehouse(data.toWarehouse, session);
    assertBranchAccess(user, from.branch);

    const details = { reason: data.reason, transfer: new Types.ObjectId() };
    const source = await decrease(session, product, from, data.quantity);
    const sent = await record(session, user, source, 'transfer-out', -data.quantity, details);
    const destination = await increase(session, product, to, data.quantity);
    const received = await record(session, user, destination, 'transfer-in', data.quantity, details);
    return { transfer: details.transfer, movements: [sent, received] };
  });
  invalidateCache('analytics:');
  return result;
};

const scoped = (user, { product, warehouse, branch }) => {
  if (branch) assertBranchAccess(user, branch);
  return { ...branchFilter(user), ...(branch && { branch }), ...(product && { product }), ...(warehouse && { warehouse }) };
};

export const listStock = ({ page, limit, ...filters }, user) =>
  paginate(Stock, { ...scoped(user, filters), quantity: { $gt: 0 } }, { page, limit }, { sort: { updatedAt: -1 }, populate });

export const listMovements = ({ page, limit, type, ...filters }, user) =>
  paginate(StockMovement, { ...scoped(user, filters), ...(type && { type }) }, { page, limit }, {
    populate: [...populate, { path: 'performedBy', select: 'name email' }],
  });

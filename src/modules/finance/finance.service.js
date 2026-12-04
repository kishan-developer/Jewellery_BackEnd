import crypto from 'node:crypto';
import { branchFilter } from '../../middlewares/permissionMiddleware.js';
import { notFound } from '../../utils/ApiError.js';
import { paginate } from '../../utils/schema.js';
import { recordAudit } from '../audit/audit.service.js';
import { Order } from '../orders/order.model.js';
import { PurchaseOrder, Supplier } from '../procurement/procurement.model.js';
import { BankAccount, CashBookEntry, Expense } from './finance.model.js';

const suffix = () => crypto.randomBytes(2).toString('hex').toUpperCase();

// ── Expenses & Expense Requests ─────────────────────────────────────────────
export function listExpenses(actor, { kind, status, ...page }) {
  const filter = {
    ...branchFilter(actor),
    ...(kind && { kind }),
    ...(status && { status }),
  };
  return paginate(Expense, filter, page, { lean: true });
}

export async function createExpense(data, actor) {
  const status = data.status ?? (data.kind === 'request' ? 'Pending' : 'Settled');
  const doc = await Expense.create({
    expenseCode: `EXP-${Date.now().toString().slice(-4)}-${suffix()}`,
    ...data,
    status,
    branch: data.branch ?? actor.branch ?? null,
    createdBy: actor._id,
  });
  await recordAudit({ actor, action: 'expense.create', entity: 'expense', entityId: doc._id, after: doc.toJSON() });
  return doc;
}

export async function updateExpenseStatus(id, { status, notes }, actor) {
  const doc = await Expense.findById(id);
  if (!doc) throw notFound('Expense');
  const before = { status: doc.status };
  doc.status = status;
  if (notes !== undefined) doc.notes = notes;
  await doc.save();
  await recordAudit({ actor, action: 'expense.status', entity: 'expense', entityId: doc._id, before, after: { status } });
  return doc;
}

// ── Cash Book ───────────────────────────────────────────────────────────────
export async function listCashBook(actor, { direction, ...page }) {
  const filter = {
    ...branchFilter(actor),
    ...(direction && { direction }),
  };
  const [paged, totalsAgg] = await Promise.all([
    paginate(CashBookEntry, filter, page, { lean: true }),
    CashBookEntry.aggregate([
      { $match: branchFilter(actor) },
      { $group: { _id: '$direction', total: { $sum: '$amount' } } },
    ]),
  ]);

  const cashIn = totalsAgg.find((r) => r._id === 'in')?.total ?? 0;
  const cashOut = totalsAgg.find((r) => r._id === 'out')?.total ?? 0;
  return { ...paged, summary: { cashIn, cashOut, closingBalance: cashIn - cashOut } };
}

export async function createCashBookEntry(data, actor) {
  const doc = await CashBookEntry.create({
    entryCode: `CSH-${Date.now().toString().slice(-4)}-${suffix()}`,
    ...data,
    branch: data.branch ?? actor.branch ?? null,
    recordedBy: actor._id,
  });
  await recordAudit({ actor, action: 'cashbook.create', entity: 'cashbook', entityId: doc._id, after: doc.toJSON() });
  return doc;
}

// ── Bank Accounts ───────────────────────────────────────────────────────────
export async function listBankAccounts() {
  const items = await BankAccount.find({ isActive: true }).sort({ isPrimary: -1, createdAt: -1 }).lean();
  const combinedBalance = items.reduce((sum, b) => sum + (b.balance || 0), 0);
  return { items, total: items.length, combinedBalance };
}

export async function createBankAccount(data, actor) {
  const doc = await BankAccount.create(data);
  await recordAudit({ actor, action: 'bank-account.create', entity: 'bank-account', entityId: doc._id, after: doc.toJSON() });
  return doc;
}

export async function updateBankAccount(id, data, actor) {
  const doc = await BankAccount.findById(id);
  if (!doc) throw notFound('Bank account');
  Object.assign(doc, data);
  await doc.save();
  await recordAudit({ actor, action: 'bank-account.update', entity: 'bank-account', entityId: doc._id, after: data });
  return doc;
}

export async function deleteBankAccount(id, actor) {
  const doc = await BankAccount.findById(id);
  if (!doc) throw notFound('Bank account');
  doc.isActive = false;
  await doc.save();
  await recordAudit({ actor, action: 'bank-account.delete', entity: 'bank-account', entityId: doc._id });
}

// ── Unified Transactions, P&L, Outstanding & GST ────────────────────────────
export async function listTransactions(actor) {
  const scope = branchFilter(actor);
  const [orders, purchases, expenses, cashEntries] = await Promise.all([
    Order.find({ ...scope, status: { $ne: 'Cancelled' } }).sort({ createdAt: -1 }).limit(30).lean(),
    PurchaseOrder.find({ status: { $ne: 'Cancelled' } }).sort({ createdAt: -1 }).limit(20).lean(),
    Expense.find({ ...scope, status: { $ne: 'Rejected' } }).sort({ createdAt: -1 }).limit(20).lean(),
    CashBookEntry.find(scope).sort({ createdAt: -1 }).limit(20).lean(),
  ]);

  const rows = [
    ...orders.map((o) => ({
      id: o.invoiceNumber || o.orderNumber,
      date: new Date(o.createdAt).toISOString().slice(0, 10),
      party: o.customerName,
      channel: `${o.paymentMethod} · ${o.channel.toUpperCase()}`,
      type: 'Sale',
      amount: o.total,
      status: o.paymentStatus === 'Paid' ? 'Settled' : 'Pending Balance',
    })),
    ...purchases.map((p) => ({
      id: p.poNumber,
      date: new Date(p.createdAt).toISOString().slice(0, 10),
      party: p.supplierName,
      channel: 'Bullion / PO',
      type: 'Purchase',
      amount: -p.amount,
      status: p.status === 'Received' ? 'Settled' : p.status,
    })),
    ...expenses.map((e) => ({
      id: e.expenseCode,
      date: new Date(e.createdAt).toISOString().slice(0, 10),
      party: e.party,
      channel: e.channel,
      type: 'Expense',
      amount: -e.amount,
      status: e.status,
    })),
    ...cashEntries.map((c) => ({
      id: c.entryCode,
      date: new Date(c.createdAt).toISOString().slice(0, 10),
      party: c.party,
      channel: 'Cash Drawer',
      type: c.direction === 'in' ? 'Cash Receipt' : 'Cash Outflow',
      amount: c.direction === 'in' ? c.amount : -c.amount,
      status: 'Settled',
    })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  const totalInflow = rows.filter((r) => r.amount > 0).reduce((s, r) => s + r.amount, 0);
  const totalOutflow = Math.abs(rows.filter((r) => r.amount < 0).reduce((s, r) => s + r.amount, 0));

  return { items: rows, total: rows.length, summary: { totalInflow, totalOutflow, netCashflow: totalInflow - totalOutflow } };
}

export async function getProfitAndLoss(actor) {
  const scope = branchFilter(actor);
  const [orderAgg, purchaseAgg, expenseAgg] = await Promise.all([
    Order.aggregate([
      { $match: { ...scope, status: { $nin: ['Cancelled', 'Returned'] } } },
      { $group: { _id: null, grossRevenue: { $sum: '$total' }, subtotal: { $sum: '$subtotal' }, outputGst: { $sum: '$tax' }, orders: { $sum: 1 } } },
    ]),
    PurchaseOrder.aggregate([
      { $match: { status: { $in: ['Approved', 'In Transit', 'Received'] } } },
      { $group: { _id: null, procurementSpend: { $sum: '$amount' } } },
    ]),
    Expense.aggregate([
      { $match: { ...scope, status: { $in: ['Approved', 'Settled'] } } },
      { $group: { _id: null, operatingExpenses: { $sum: '$amount' } } },
    ]),
  ]);

  const grossRevenue = Math.round(orderAgg[0]?.grossRevenue ?? 0);
  const outputGst = Math.round(orderAgg[0]?.outputGst ?? 0);
  const procurementSpend = Math.round(purchaseAgg[0]?.procurementSpend ?? 0);
  const operatingExpenses = Math.round(expenseAgg[0]?.operatingExpenses ?? 0);
  const grossMargin = Math.round(grossRevenue * 0.19);
  const netProfit = grossMargin - operatingExpenses;

  return {
    grossRevenue,
    outputGst,
    procurementSpend,
    operatingExpenses,
    grossMargin,
    netProfit,
    netMarginPercent: grossRevenue > 0 ? Number(((netProfit / grossRevenue) * 100).toFixed(2)) : 0,
    ordersCount: orderAgg[0]?.orders ?? 0,
  };
}

export async function getOutstandingPayments(actor) {
  const scope = branchFilter(actor);
  const [unpaidOrders, suppliers, pendingExpenses] = await Promise.all([
    Order.find({ ...scope, paymentStatus: 'Pending', status: { $nin: ['Cancelled', 'Returned'] } })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean(),
    Supplier.find({ balance: { $gt: 0 }, isActive: true }).sort({ balance: -1 }).lean(),
    Expense.find({ ...scope, status: 'Pending' }).sort({ createdAt: -1 }).lean(),
  ]);

  const totalReceivables = unpaidOrders.reduce((s, o) => s + (o.total || 0), 0);
  const totalSupplierPayables = suppliers.reduce((s, sup) => s + (sup.balance || 0), 0);
  const totalPendingExpenses = pendingExpenses.reduce((s, e) => s + (e.amount || 0), 0);

  return {
    receivables: unpaidOrders.map((o) => ({
      id: o.invoiceNumber || o.orderNumber,
      party: o.customerName,
      amount: o.total,
      status: o.paymentStatus,
      date: o.createdAt,
    })),
    payables: suppliers.map((s) => ({
      id: s.code,
      party: s.name,
      amount: s.balance,
      activeOrders: s.activeOrders,
    })),
    pendingExpenses,
    summary: { totalReceivables, totalSupplierPayables, totalPendingExpenses },
  };
}

export async function getGstReport(actor) {
  const scope = branchFilter(actor);
  const [orderAgg, purchaseAgg] = await Promise.all([
    Order.aggregate([
      { $match: { ...scope, status: { $nin: ['Cancelled', 'Returned'] } } },
      { $group: { _id: null, taxableTurnover: { $sum: '$subtotal' }, outputGst: { $sum: '$tax' } } },
    ]),
    PurchaseOrder.aggregate([
      { $match: { status: 'Received' } },
      { $group: { _id: null, totalPurchases: { $sum: '$amount' } } },
    ]),
  ]);

  const taxableTurnover = Math.round(orderAgg[0]?.taxableTurnover ?? 0);
  const outputGst = Math.round(orderAgg[0]?.outputGst ?? 0);
  const cgst = Math.round(outputGst / 2);
  const sgst = outputGst - cgst;
  const inputTaxCredit = Math.round((purchaseAgg[0]?.totalPurchases ?? 0) * 0.03);
  const netGstPayable = Math.max(0, outputGst - inputTaxCredit);

  return {
    taxableTurnover,
    outputGst,
    cgst,
    sgst,
    inputTaxCredit,
    netGstPayable,
    hsnBreakdown: [
      {
        hsn: '7113',
        description: 'Articles of Gold Jewellery (24K, 22K, 18K & 14K)',
        gstRate: 3,
        taxableValue: Math.round(taxableTurnover * 0.92),
        cgst: Math.round(cgst * 0.92),
        sgst: Math.round(sgst * 0.92),
      },
      {
        hsn: '9988',
        description: 'Jewellery Making & Job Work Charges',
        gstRate: 5,
        taxableValue: Math.round(taxableTurnover * 0.08),
        cgst: Math.round(cgst * 0.08),
        sgst: Math.round(sgst * 0.08),
      },
    ],
  };
}

import crypto from 'node:crypto';
import { branchFilter } from '../../middlewares/permissionMiddleware.js';
import { notFound } from '../../utils/ApiError.js';
import { paginate } from '../../utils/schema.js';
import { recordAudit } from '../audit/audit.service.js';
import { Order } from '../orders/order.model.js';
import { PurchaseOrder, Supplier } from '../procurement/procurement.model.js';
import { BankAccount, CashBookEntry, Expense, ManualTransaction } from './finance.model.js';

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

function inferPaymentMethod(channelOrMethod) {
  const lower = String(channelOrMethod ?? '').toLowerCase();
  if (lower.includes('razorpay')) return 'Razorpay';
  if (lower.includes('cash')) return 'Cash';
  if (lower.includes('upi')) return 'UPI';
  if (lower.includes('card') || lower.includes('pos')) return 'Card';
  return 'Bank';
}

// ── Unified Transactions, P&L, Outstanding & GST ────────────────────────────
export async function listTransactions(actor, query = {}) {
  const scope = branchFilter(actor);
  const [orders, purchases, expenses, cashEntries, manualTxns] = await Promise.all([
    Order.find({ ...scope, status: { $ne: 'Cancelled' } }).sort({ createdAt: -1 }).limit(50).lean(),
    PurchaseOrder.find({ status: { $ne: 'Cancelled' } }).sort({ createdAt: -1 }).limit(30).lean(),
    Expense.find({ ...scope, status: { $ne: 'Rejected' } }).sort({ createdAt: -1 }).limit(30).lean(),
    CashBookEntry.find(scope).sort({ createdAt: -1 }).limit(30).lean(),
    ManualTransaction.find(scope).sort({ date: -1, createdAt: -1 }).limit(50).lean(),
  ]);

  const allRows = [
    ...orders.map((o) => {
      const orderAmount = Number(o.grandTotal ?? o.total ?? 0);
      const method = inferPaymentMethod(o.paymentMethod || o.paymentGateway?.provider);
      const ref = o.paymentGateway?.razorpayPaymentId || o.paymentGateway?.razorpayOrderId || '';
      return {
        id: o.invoiceNumber || o.orderNumber || String(o._id),
        recordId: String(o._id),
        source: 'order',
        date: new Date(o.createdAt).toISOString().slice(0, 10),
        party: o.customerName,
        paymentMethod: method,
        channel: `${o.paymentMethod || method} · ${String(o.channel || 'online').toUpperCase()}`,
        type: 'Sale',
        amount: orderAmount,
        status:
          o.paymentStatus === 'Paid'
            ? 'Settled'
            : o.paymentStatus === 'Failed'
              ? 'Failed'
              : o.paymentStatus === 'Refunded'
                ? 'Refunded'
                : 'Pending Balance',
        referenceId: ref,
        notes: o.note || '',
        isManual: false,
      };
    }),
    ...purchases.map((p) => ({
      id: p.poNumber,
      recordId: String(p._id),
      source: 'purchase',
      date: new Date(p.createdAt).toISOString().slice(0, 10),
      party: p.supplierName,
      paymentMethod: 'Bank',
      channel: 'Bullion / PO',
      type: 'Purchase',
      amount: -Math.abs(Number(p.amount ?? 0)),
      status: p.status === 'Received' ? 'Settled' : p.status,
      referenceId: p.poNumber || '',
      notes: '',
      isManual: false,
    })),
    ...expenses.map((e) => ({
      id: e.expenseCode,
      recordId: String(e._id),
      source: 'expense',
      date: new Date(e.createdAt).toISOString().slice(0, 10),
      party: e.party,
      paymentMethod: inferPaymentMethod(e.channel),
      channel: e.channel,
      type: 'Expense',
      amount: -Math.abs(Number(e.amount ?? 0)),
      status: e.status,
      referenceId: e.expenseCode,
      notes: e.notes || '',
      isManual: false,
    })),
    ...cashEntries.map((c) => ({
      id: c.entryCode,
      recordId: String(c._id),
      source: 'cashbook',
      date: new Date(c.createdAt).toISOString().slice(0, 10),
      party: c.party,
      paymentMethod: 'Cash',
      channel: 'Cash Drawer',
      type: c.direction === 'in' ? 'Cash Receipt' : 'Cash Outflow',
      amount: c.direction === 'in' ? Number(c.amount ?? 0) : -Math.abs(Number(c.amount ?? 0)),
      status: 'Settled',
      referenceId: c.entryCode,
      notes: c.description || '',
      isManual: false,
    })),
    ...manualTxns.map((m) => {
      const receiptImages =
        Array.isArray(m.receiptImages) && m.receiptImages.length > 0
          ? m.receiptImages
          : m.receiptImage
            ? [m.receiptImage]
            : [];
      return {
        id: m.txnCode,
        recordId: String(m._id),
        source: 'manual',
        date: m.date || new Date(m.createdAt).toISOString().slice(0, 10),
        party: m.party,
        paymentMethod: m.paymentMethod,
        channel: m.channel || `${m.paymentMethod} · Manual`,
        type: m.type,
        amount: m.direction === 'in' ? Math.abs(Number(m.amount ?? 0)) : -Math.abs(Number(m.amount ?? 0)),
        status: m.status,
        referenceId: m.referenceId || m.txnCode,
        receiptImage: m.receiptImage || receiptImages[0] || '',
        receiptImages,
        notes: m.notes || '',
        isManual: true,
      };
    }),
  ].sort((a, b) => b.date.localeCompare(a.date));

  const qLower = String(query.q ?? '').trim().toLowerCase();
  const rows = allRows.filter((r) => {
    if (query.paymentMethod && r.paymentMethod !== query.paymentMethod) return false;
    if (query.direction === 'in' && r.amount < 0) return false;
    if (query.direction === 'out' && r.amount >= 0) return false;
    if (query.status && r.status !== query.status) return false;
    if (query.type && r.type !== query.type) return false;
    if (query.source && r.source !== query.source) return false;
    if (query.dateFrom && r.date < query.dateFrom) return false;
    if (query.dateTo && r.date > query.dateTo) return false;
    if (qLower) {
      const haystack = `${r.id} ${r.party} ${r.channel} ${r.referenceId} ${r.notes} ${r.type}`.toLowerCase();
      if (!haystack.includes(qLower)) return false;
    }
    return true;
  });

  const totalInflow = rows.filter((r) => r.amount > 0).reduce((s, r) => s + r.amount, 0);
  const totalOutflow = Math.abs(rows.filter((r) => r.amount < 0).reduce((s, r) => s + r.amount, 0));
  const razorpayTotal = rows
    .filter((r) => r.paymentMethod === 'Razorpay')
    .reduce((s, r) => s + r.amount, 0);
  const cashTotal = rows
    .filter((r) => r.paymentMethod === 'Cash')
    .reduce((s, r) => s + r.amount, 0);

  return {
    items: rows,
    total: rows.length,
    summary: { totalInflow, totalOutflow, netCashflow: totalInflow - totalOutflow, razorpayTotal, cashTotal },
  };
}

function normalizeReceiptPayload(data) {
  const next = { ...data };
  if (Array.isArray(next.receiptImages)) {
    const cleaned = [...new Set(next.receiptImages.map((s) => String(s).trim()).filter(Boolean))];
    next.receiptImages = cleaned;
    next.receiptImage = next.receiptImage?.trim() || cleaned[0] || '';
  } else if (typeof next.receiptImage === 'string') {
    const trimmed = next.receiptImage.trim();
    next.receiptImage = trimmed;
    next.receiptImages = trimmed ? [trimmed] : [];
  }
  return next;
}

export async function createManualTransaction(data, actor) {
  const normalized = normalizeReceiptPayload(data);
  const dateStr = normalized.date || new Date().toISOString().slice(0, 10);
  const channelLabel = normalized.channel?.trim() || `${normalized.paymentMethod} · Manual`;
  const doc = await ManualTransaction.create({
    txnCode: `TXN-${Date.now().toString().slice(-4)}-${suffix()}`,
    date: dateStr,
    party: normalized.party,
    paymentMethod: normalized.paymentMethod,
    channel: channelLabel,
    type: normalized.type,
    direction: normalized.direction,
    amount: normalized.amount,
    status: normalized.status ?? 'Settled',
    referenceId: normalized.referenceId ?? '',
    receiptImage: normalized.receiptImage ?? '',
    receiptImages: normalized.receiptImages ?? [],
    notes: normalized.notes ?? '',
    branch: normalized.branch ?? actor.branch ?? null,
    recordedBy: actor._id,
  });
  await recordAudit({
    actor,
    action: 'transaction.create',
    entity: 'manual-transaction',
    entityId: doc._id,
    after: doc.toJSON(),
  });
  return {
    id: doc.txnCode,
    recordId: String(doc._id),
    source: 'manual',
    date: doc.date,
    party: doc.party,
    paymentMethod: doc.paymentMethod,
    channel: doc.channel,
    type: doc.type,
    amount: doc.direction === 'in' ? doc.amount : -doc.amount,
    status: doc.status,
    referenceId: doc.referenceId || doc.txnCode,
    receiptImage: doc.receiptImage || '',
    receiptImages: doc.receiptImages ?? [],
    notes: doc.notes,
    isManual: true,
  };
}

export async function updateManualTransaction(id, data, actor) {
  const doc = await ManualTransaction.findById(id);
  if (!doc) throw notFound('Manual transaction');
  const normalized = normalizeReceiptPayload(data);
  const before = {
    status: doc.status,
    receiptImages: doc.receiptImages,
    notes: doc.notes,
  };
  if (normalized.status !== undefined) doc.status = normalized.status;
  if (normalized.notes !== undefined) doc.notes = normalized.notes;
  if (normalized.referenceId !== undefined) doc.referenceId = normalized.referenceId;
  if (normalized.receiptImage !== undefined) doc.receiptImage = normalized.receiptImage;
  if (normalized.receiptImages !== undefined) doc.receiptImages = normalized.receiptImages;
  await doc.save();
  await recordAudit({
    actor,
    action: 'transaction.update',
    entity: 'manual-transaction',
    entityId: doc._id,
    before,
    after: {
      status: doc.status,
      receiptImages: doc.receiptImages,
      notes: doc.notes,
    },
  });
  return doc;
}

export async function updateManualTransactionStatus(id, { status, notes }, actor) {
  const doc = await ManualTransaction.findById(id);
  if (!doc) throw notFound('Manual transaction');
  const before = { status: doc.status };
  doc.status = status;
  if (notes !== undefined) doc.notes = notes;
  await doc.save();
  await recordAudit({
    actor,
    action: 'transaction.status',
    entity: 'manual-transaction',
    entityId: doc._id,
    before,
    after: { status },
  });
  return doc;
}

export async function deleteManualTransaction(id, actor) {
  const doc = await ManualTransaction.findById(id);
  if (!doc) throw notFound('Manual transaction');
  await ManualTransaction.deleteOne({ _id: id });
  await recordAudit({
    actor,
    action: 'transaction.delete',
    entity: 'manual-transaction',
    entityId: doc._id,
    before: doc.toJSON(),
  });
}

export async function getProfitAndLoss(actor) {
  const scope = branchFilter(actor);
  const [orderAgg, purchaseAgg, expenseAgg] = await Promise.all([
    Order.aggregate([
      { $match: { ...scope, status: { $nin: ['Cancelled', 'Returned'] }, paymentStatus: 'Paid' } },
      { $group: { _id: null, grossRevenue: { $sum: '$grandTotal' }, subtotal: { $sum: '$subtotal' }, outputGst: { $sum: '$gstTotal' }, orders: { $sum: 1 } } },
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
    Order.find({ ...scope, paymentStatus: { $in: ['Pending', 'Failed'] }, status: { $nin: ['Cancelled', 'Returned'] } })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean(),
    Supplier.find({ balance: { $gt: 0 }, isActive: true }).sort({ balance: -1 }).lean(),
    Expense.find({ ...scope, status: 'Pending' }).sort({ createdAt: -1 }).lean(),
  ]);

  const totalReceivables = unpaidOrders.reduce((s, o) => s + Number(o.grandTotal ?? o.total ?? 0), 0);
  const totalSupplierPayables = suppliers.reduce((s, sup) => s + (sup.balance || 0), 0);
  const totalPendingExpenses = pendingExpenses.reduce((s, e) => s + (e.amount || 0), 0);

  return {
    receivables: unpaidOrders.map((o) => ({
      id: o.invoiceNumber || o.orderNumber,
      party: o.customerName,
      amount: Number(o.grandTotal ?? o.total ?? 0),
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
      { $match: { ...scope, status: { $nin: ['Cancelled', 'Returned'] }, paymentStatus: 'Paid' } },
      { $group: { _id: null, taxableTurnover: { $sum: '$subtotal' }, outputGst: { $sum: '$gstTotal' } } },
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

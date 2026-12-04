import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { startApp } from './helpers.js';

// Minimal valid 1x1 PNG buffer
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

describe('extended modules: uploads, inventory extras, procurement, workshop, finance & customer portal', () => {
  let env;
  let admin;
  let customerA;
  let customerB;
  let branchId;

  before(async () => {
    env = await startApp();
    admin = await env.as('admin');
    customerA = await env.as('customer');
    customerB = await env.as('customer');

    const br = await admin.post('/branches', { name: 'Hazratganj Flagship', code: 'LKO-HZ', address: 'MG Marg, Lucknow' });
    branchId = br.body._id;
  });

  after(() => env.stop());

  it('uploads images via base64/multipart, rejects invalid files, serves static file & deletes safely', async () => {
    // Valid base64 upload
    const uploaded = await admin.post('/uploads', {
      folder: 'banners',
      filename: 'test-banner.png',
      dataUrl: `data:image/png;base64,${TINY_PNG.toString('base64')}`,
    });
    assert.equal(uploaded.status, 201);
    assert.equal(uploaded.body.success, true);
    assert.match(uploaded.body.url, /^\/uploads\/banners\/test-banner-.*\.png$/);

    // Served statically
    const fetchedFile = await env.api.get(uploaded.body.url);
    assert.equal(fetchedFile.status, 200);

    // Lists uploaded files
    const listed = await admin.get('/uploads?folder=banners');
    assert.equal(listed.status, 200);
    assert.ok(listed.body.items.some((f) => f.filename === uploaded.body.filename));

    // Rejects non-image magic bytes
    const fake = await admin.post('/uploads', {
      folder: 'banners',
      filename: 'evil.png',
      dataUrl: `data:image/png;base64,${Buffer.from('not-a-real-image').toString('base64')}`,
    });
    assert.equal(fake.status, 422);

    // Customer cannot upload
    const custDenied = await customerA.post('/uploads', {
      folder: 'banners',
      dataUrl: `data:image/png;base64,${TINY_PNG.toString('base64')}`,
    });
    assert.equal(custDenied.status, 403);

    // Cleanup delete
    const del = await admin.delete(`/uploads/banners/${uploaded.body.filename}`);
    assert.equal(del.status, 204);
  });

  it('inventory extras: stock requests, physical audits, and damaged jewellery lifecycle', async () => {
    const reqCreate = await admin.post('/inventory/requests', {
      branch: branchId,
      itemName: 'Heirloom Gold Bead Necklace',
      sku: 'DJ-NEC-101',
      quantity: 3,
      notes: 'Bridal display replenishment',
    });
    assert.equal(reqCreate.status, 201);
    const reqApprove = await admin.patch(`/inventory/requests/${reqCreate.body._id}/status`, { status: 'Approved' });
    assert.equal(reqApprove.status, 200);
    assert.equal(reqApprove.body.status, 'Approved');

    const audit = await admin.post('/inventory/audits', {
      branch: branchId,
      warehouseName: 'Hazratganj Main Vault',
      items: [
        { sku: 'DJ-RIN-101', productName: 'Aria Ring', systemQty: 5, physicalQty: 5 },
        { sku: 'DJ-NEC-102', productName: 'Royal Necklace', systemQty: 3, physicalQty: 2 },
      ],
    });
    assert.equal(audit.status, 201);
    assert.equal(audit.body.matchedCount, 1);
    assert.equal(audit.body.discrepancyCount, 1);

    const dmg = await admin.post('/inventory/damaged', {
      branch: branchId,
      sku: 'DJ-EAR-109',
      productName: 'Noor Gold Jhumka',
      netWeightGrams: 7.6,
      issue: 'Bent push-back post',
    });
    assert.equal(dmg.status, 201);
    const dmgUpdated = await admin.patch(`/inventory/damaged/${dmg.body._id}`, {
      status: 'Restored',
      disposition: 'Workshop Re-solder complete',
    });
    assert.equal(dmgUpdated.status, 200);
    assert.equal(dmgUpdated.body.status, 'Restored');
  });

  it('procurement: suppliers and purchase orders track balances and prevent deleting active suppliers', async () => {
    const sup = await admin.post('/suppliers', {
      name: 'Kashi Bullion & Refiners',
      city: 'Varanasi',
      specialty: '24K BIS Gold Bars',
      rating: 4.9,
    });
    assert.equal(sup.status, 201);

    const po = await admin.post('/purchases', {
      supplier: sup.body._id,
      itemsDescription: '24K Gold Bar (100g)',
      weightGrams: 100,
      amount: 1260000,
      status: 'Approved',
    });
    assert.equal(po.status, 201);

    // Supplier with active PO cannot be deleted
    const blockedDel = await admin.delete(`/suppliers/${sup.body._id}`);
    assert.equal(blockedDel.status, 409);

    // Receive PO
    const received = await admin.patch(`/purchases/${po.body._id}/status`, { status: 'Received' });
    assert.equal(received.status, 200);
    assert.equal(received.body.status, 'Received');

    // Now supplier can be deleted cleanly
    const delOk = await admin.delete(`/suppliers/${sup.body._id}`);
    assert.equal(delOk.status, 204);
  });

  it('workshop: repairs, old-gold exchanges & customer bespoke requests work end-to-end', async () => {
    const repair = await admin.post('/repairs', {
      customerName: 'Ananya Iyer',
      itemDescription: '22K Bangle hinge repair',
      goldsmith: 'Ustad Imran Ali',
      estimate: 1800,
    });
    assert.equal(repair.status, 201);
    const advanced = await admin.patch(`/repairs/${repair.body._id}/status`, { status: 'Ready for Pickup' });
    assert.equal(advanced.status, 200);
    assert.equal(advanced.body.status, 'Ready for Pickup');

    const exchange = await admin.post('/exchanges', {
      customerName: 'Kabir Singh',
      oldGoldDescription: '14.2g 22K Old Chain',
      weightGrams: 14.2,
      purity: '22K',
      evaluatedValue: 162400,
      newOrderDescription: 'Heirloom Gold Bead Necklace',
    });
    assert.equal(exchange.status, 201);
    const excDone = await admin.patch(`/exchanges/${exchange.body._id}/status`, { status: 'Completed' });
    assert.equal(excDone.status, 200);

    // Customer submits bespoke request; other customer cannot see it; admin can quote it
    const bespoke = await customerA.post('/custom-requests', {
      designDescription: '22K antique bridal choker with ruby drops',
      estimatedBudget: '₹1,20,000',
      preferredPurity: '22K Yellow Gold (916)',
    });
    assert.equal(bespoke.status, 201);

    const custBList = await customerB.get('/custom-requests');
    assert.equal(custBList.body.items.length, 0);

    const quoted = await admin.patch(`/custom-requests/${bespoke.body._id}/status`, {
      status: 'Quoted',
      quotedAmount: 118500,
    });
    assert.equal(quoted.status, 200);
    assert.equal(quoted.body.quotedAmount, 118500);
  });

  it('finance: expenses, cash book, bank accounts, transactions, P&L, outstanding & GST reports', async () => {
    const exp = await admin.post('/expenses', {
      kind: 'request',
      party: 'BIS Hallmarking Centre',
      category: 'Hallmarking',
      channel: 'NEFT · HDFC',
      amount: 14500,
    });
    assert.equal(exp.status, 201);
    assert.equal(exp.body.status, 'Pending');

    const settled = await admin.patch(`/expenses/${exp.body._id}/status`, { status: 'Settled' });
    assert.equal(settled.status, 200);

    const cashIn = await admin.post('/cash-book', {
      direction: 'in',
      party: 'Counter Cash Advance',
      amount: 50000,
    });
    assert.equal(cashIn.status, 201);
    const cashBook = await admin.get('/cash-book');
    assert.equal(cashBook.status, 200);
    assert.equal(cashBook.body.summary.closingBalance, 50000);

    const bank = await admin.post('/bank-accounts', {
      bank: 'HDFC Bank',
      accountNumberMasked: '•••• 8821',
      branch: 'Hazratganj, Lucknow',
      type: 'Current Account',
      balance: 4860000,
    });
    assert.equal(bank.status, 201);

    const [txns, pnl, outstanding, gst] = await Promise.all([
      admin.get('/finance/transactions'),
      admin.get('/finance/pnl'),
      admin.get('/finance/outstanding'),
      admin.get('/finance/gst-report'),
    ]);
    assert.equal(txns.status, 200);
    assert.ok(txns.body.items.length >= 2);
    assert.equal(pnl.status, 200);
    assert.equal(pnl.body.operatingExpenses, 14500);
    assert.equal(outstanding.status, 200);
    assert.equal(gst.status, 200);
    assert.equal(gst.body.hsnBreakdown.length, 2);
  });

  it('customer portal: addresses (IDOR-safe), wishlist, gold saving schemes & support tickets', async () => {
    const addr = await customerA.post('/addresses', {
      label: 'Home',
      line1: 'B-14 Nirala Nagar, Lucknow',
      pincode: '226020',
      phone: '+91 98201 44512',
      isDefault: true,
    });
    assert.equal(addr.status, 201);

    // Customer B cannot modify or delete Customer A's address
    const idorAttempt = await customerB.delete(`/addresses/${addr.body._id}`);
    assert.equal(idorAttempt.status, 404);

    // Wishlist add & remove
    const wishAdd = await customerA.post('/wishlist/aria-classic-gold-band', { name: 'Aria Classic Gold Band' });
    assert.equal(wishAdd.status, 201);
    assert.equal(wishAdd.body.items.length, 1);
    const wishDel = await customerA.delete('/wishlist/aria-classic-gold-band');
    assert.equal(wishDel.status, 200);
    assert.equal(wishDel.body.items.length, 0);

    // Gold saving scheme enrollment + installment locks 22K grams
    const scheme = await customerA.post('/gold-schemes', {
      planName: 'Swarna Samriddhi 11+1 Gold Plan',
      monthlyAmount: 10000,
      totalInstallments: 11,
    });
    assert.equal(scheme.status, 201);
    const paid = await customerA.post(`/gold-schemes/${scheme.body._id}/installments`, { amount: 10000 });
    assert.equal(paid.status, 200);
    assert.equal(paid.body.paidInstallments, 1);
    assert.ok(paid.body.accumulatedGrams22k > 0);

    // Support ticket created by Customer A, hidden from Customer B, resolved by Admin
    const ticket = await customerA.post('/support-tickets', {
      subject: 'Need BIS HUID digital certificate copy',
      category: 'Certificates',
    });
    assert.equal(ticket.status, 201);

    const custBTickets = await customerB.get('/support-tickets');
    assert.equal(custBTickets.body.items.length, 0);

    const resolved = await admin.patch(`/support-tickets/${ticket.body._id}`, {
      status: 'Resolved',
      resolutionNote: 'Emailed PDF certificate.',
    });
    assert.equal(resolved.status, 200);
    assert.equal(resolved.body.status, 'Resolved');
  });
});

import { invalidateCache, remember } from '../../utils/cache.js';
import { calculatePrice, parseCarat, round2 } from '../../utils/pricing.js';
import { paginate } from '../../utils/schema.js';
import { withTransaction } from '../../utils/transaction.js';
import { recordAudit } from '../audit/audit.service.js';
import { Product } from '../products/product.model.js';
import { StoreSetting } from '../settings/setting.model.js';
import { getSettings } from '../settings/setting.service.js';
import { ADMIN_GOLD_CARATS, METALS } from './metalRate.constants.js';
import { MetalRate } from './metalRate.model.js';

const CACHE_TTL_MS = 60_000;

export async function currentRates() {
  return remember('metal-rates:current', CACHE_TTL_MS, async () => {
    const now = new Date();
    const rates = await Promise.all(
      METALS.map((metal) =>
        MetalRate.findOne({ metal, carat: null, effectiveFrom: { $lte: now } })
          .sort({ effectiveFrom: -1, createdAt: -1 })
          .lean(),
      ),
    );
    return rates.filter(Boolean);
  });
}

export async function currentCaratRates() {
  return remember('metal-rates:carats', CACHE_TTL_MS, async () => {
    const now = new Date();
    const [baseGold, otherSetting, historySetting, ...caratDocs] = await Promise.all([
      MetalRate.findOne({ metal: 'gold', carat: null, effectiveFrom: { $lte: now } })
        .sort({ effectiveFrom: -1, createdAt: -1 })
        .lean(),
      StoreSetting.findOne({ key: 'other_metal_rates' }).lean(),
      StoreSetting.findOne({ key: 'carat_rate_history' }).lean(),
      ...ADMIN_GOLD_CARATS.map((carat) =>
        MetalRate.findOne({ metal: 'gold', carat, effectiveFrom: { $lte: now } })
          .sort({ effectiveFrom: -1, createdAt: -1 })
          .lean(),
      ),
    ]);

    const map = {};
    ADMIN_GOLD_CARATS.forEach((carat, idx) => {
      if (caratDocs[idx]) map[carat] = caratDocs[idx].ratePerGram;
    });

    const rate24PerGram = map[24] ?? baseGold?.ratePerGram ?? 0;
    const rate18PerGram = map[18] ?? (rate24PerGram ? round2(rate24PerGram * (18 / 24)) : 0);
    const rate14PerGram = map[14] ?? (rate24PerGram ? round2(rate24PerGram * (14 / 24)) : 0);

    const latestTimestamp =
      caratDocs
        .filter(Boolean)
        .map((doc) => doc.effectiveFrom)
        .sort((a, b) => new Date(b) - new Date(a))[0] ??
      baseGold?.effectiveFrom ??
      null;

    const otherMetals = Array.isArray(otherSetting?.value) ? otherSetting.value : [];
    const history = Array.isArray(historySetting?.value) ? historySetting.value : [];
    const store = await getSettings().catch(() => null);

    return {
      city: store?.city || '',
      gold24kPer10g: Math.round(rate24PerGram * 10),
      gold18kPer10g: Math.round(rate18PerGram * 10),
      gold14kPer10g: Math.round(rate14PerGram * 10),
      perGram: { 24: rate24PerGram, 18: rate18PerGram, 14: rate14PerGram },
      otherMetals,
      history,
      updatedAt: latestTimestamp,
      effectiveFrom: latestTimestamp,
    };
  });
}

export async function setRate(data, actor) {
  const previous = (await currentRates()).find((rate) => rate.metal === data.metal);
  const rate = await MetalRate.create({
    ...data,
    carat: data.carat ?? null,
    effectiveFrom: data.effectiveFrom ?? new Date(),
    setBy: actor._id,
  });
  invalidateCache('metal-rates:');
  invalidateCache('analytics:');
  await recordAudit({
    actor,
    action: 'metal-rate.set',
    entity: 'metalRate',
    entityId: rate._id,
    before: previous && { ratePerGram: previous.ratePerGram },
    after: { metal: rate.metal, carat: rate.carat, ratePerGram: rate.ratePerGram, effectiveFrom: rate.effectiveFrom },
  });
  return rate;
}

// Atomically updates 24K, 18K, and 14K gold rates (and optional diamond/silver/stone rates) so every dynamic product auto-reprices.
export async function setCaratRates({ gold24kPer10g, gold18kPer10g, gold14kPer10g, otherMetals, effectiveFrom, note }, actor) {
  const before = await currentCaratRates();
  const timestamp = effectiveFrom ?? new Date();
  const r24 = round2(gold24kPer10g / 10);
  const r18 = round2(gold18kPer10g / 10);
  const r14 = round2(gold14kPer10g / 10);

  const normalizedOthers = Array.isArray(otherMetals)
    ? otherMetals.map((item, idx) => ({
        id: item.id || `${item.category}-${idx + 1}`,
        category: item.category,
        name: item.name,
        unit: item.unit ?? 'per_gram',
        rate: Math.round(item.rate),
      }))
    : null;

  await withTransaction(async (session) => {
    const docs = [
      { metal: 'gold', carat: null, ratePerGram: r24, effectiveFrom: timestamp, note: note ?? 'Carat-wise 24K rate update', setBy: actor._id },
      { metal: 'gold', carat: 24, ratePerGram: r24, effectiveFrom: timestamp, note, setBy: actor._id },
      { metal: 'gold', carat: 18, ratePerGram: r18, effectiveFrom: timestamp, note, setBy: actor._id },
      { metal: 'gold', carat: 14, ratePerGram: r14, effectiveFrom: timestamp, note, setBy: actor._id },
    ];
    if (normalizedOthers) {
      for (const item of normalizedOthers) {
        docs.push({
          metal: item.category,
          carat: null,
          label: item.name,
          unit: item.unit,
          displayRate: item.rate,
          ratePerGram: item.unit === 'per_10g' ? round2(item.rate / 10) : item.rate,
          effectiveFrom: timestamp,
          note: note ?? `${item.name} rate update`,
          setBy: actor._id,
        });
      }
      await StoreSetting.findOneAndUpdate(
        { key: 'other_metal_rates' },
        { $set: { key: 'other_metal_rates', value: normalizedOthers, updatedBy: actor._id } },
        { upsert: true, session },
      );
    }
    await MetalRate.insertMany(docs, { session });

    const formattedDate = new Intl.DateTimeFormat('en-IN', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      timeZone: 'Asia/Kolkata',
    }).format(timestamp);

    const historyEntry = {
      date: formattedDate,
      gold24kPer10g: Math.round(gold24kPer10g),
      gold18kPer10g: Math.round(gold18kPer10g),
      gold14kPer10g: Math.round(gold14kPer10g),
      otherMetals: normalizedOthers ?? before.otherMetals ?? [],
      updatedBy: actor?.name || actor?.email || 'Admin',
      updatedAt: timestamp.toISOString(),
    };

    const existingHistoryDoc = await StoreSetting.findOne({ key: 'carat_rate_history' }).session(session).lean();
    const nextHistory = [historyEntry, ...(Array.isArray(existingHistoryDoc?.value) ? existingHistoryDoc.value : [])].slice(
      0,
      30,
    );
    await StoreSetting.findOneAndUpdate(
      { key: 'carat_rate_history' },
      { $set: { key: 'carat_rate_history', value: nextHistory, updatedBy: actor?._id ?? null } },
      { upsert: true, session },
    );
  });

  invalidateCache('metal-rates:');
  invalidateCache('analytics:');

  const affectedProducts = await Product.countDocuments({ deletedAt: null, isActive: true, metalType: 'gold', sellingPrice: null });

  await recordAudit({
    actor,
    action: 'metal-rate.carat-set',
    entity: 'metalRate',
    before: {
      gold24kPer10g: before.gold24kPer10g,
      gold18kPer10g: before.gold18kPer10g,
      gold14kPer10g: before.gold14kPer10g,
      otherMetals: before.otherMetals,
    },
    after: {
      gold24kPer10g,
      gold18kPer10g,
      gold14kPer10g,
      ...(normalizedOthers ? { otherMetals: normalizedOthers } : {}),
      affectedProducts,
    },
  });

  return {
    ...(await currentCaratRates()),
    affectedProducts,
  };
}

export async function previewRepricing({ gold24kPer10g, gold18kPer10g, gold14kPer10g }) {
  const [currentBase, currentCarats, products] = await Promise.all([
    currentRates(),
    currentCaratRates(),
    Product.find({ deletedAt: null, isActive: true, metalType: 'gold' })
      .select('name sku metalType purity purityPercentage netWeight makingCharge stoneCharges gstRate sellingPrice')
      .lean(),
  ]);

  const currentGoldBase = currentBase.find((r) => r.metal === 'gold')?.ratePerGram ?? 0;
  const proposedPerGram = {
    24: round2(gold24kPer10g / 10),
    18: round2(gold18kPer10g / 10),
    14: round2(gold14kPer10g / 10),
  };

  const items = products.map((product) => {
    const currentPrice = currentGoldBase ? calculatePrice(product, currentGoldBase, currentCarats.perGram) : null;
    const projectedPrice = calculatePrice(product, proposedPerGram[24], proposedPerGram);
    return {
      productId: product._id,
      name: product.name,
      sku: product.sku,
      carat: parseCarat(product.purity, product.purityPercentage),
      netWeight: product.netWeight,
      currentTotal: currentPrice?.total ?? 0,
      projectedTotal: projectedPrice.total,
      difference: round2(projectedPrice.total - (currentPrice?.total ?? 0)),
      breakdown: projectedPrice,
    };
  });

  return {
    proposed: { gold24kPer10g, gold18kPer10g, gold14kPer10g, perGram: proposedPerGram },
    count: items.length,
    items,
  };
}

export const rateHistory = ({ metal, carat, ...page }) =>
  paginate(
    MetalRate,
    { ...(metal && { metal }), ...(carat != null && { carat }) },
    page,
    {
      sort: { effectiveFrom: -1, createdAt: -1 },
      populate: [{ path: 'setBy', select: 'name email' }],
      lean: true,
    },
  );

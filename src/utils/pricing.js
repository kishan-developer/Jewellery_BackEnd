export const round2 = (amount) => Math.round((amount + Number.EPSILON) * 100) / 100;

export function parseCarat(purity, purityPercentage) {
  const match = String(purity ?? '').match(/\b(24|22|18|14)\s*K\b/i);
  if (match) return Number(match[1]);
  if (typeof purityPercentage === 'number') {
    if (purityPercentage >= 98) return 24;
    if (purityPercentage >= 88) return 22;
    if (purityPercentage >= 70) return 18;
    if (purityPercentage >= 55) return 14;
  }
  return null;
}

function computeMakingCharge(makingCharge, metalValue, netWeight) {
  if (!makingCharge) return 0;
  if (makingCharge.type === 'percentage') return round2((metalValue * makingCharge.value) / 100);
  if (makingCharge.type === 'per_gram') return round2(netWeight * makingCharge.value);
  return round2(makingCharge.value);
}

function computeAdditionalCharges(additionalCharges, metalValue) {
  if (!additionalCharges) return 0;
  const setting = Number(additionalCharges.stoneSetting ?? 0);
  const wastagePct = Number(additionalCharges.wastagePercent ?? 0);
  const wastageAmt = Number(additionalCharges.wastageAmount ?? 0);
  const other = Number(additionalCharges.otherCharges ?? 0);
  const discount = Number(additionalCharges.discount ?? 0);
  const wastageTotal = wastageAmt > 0 ? wastageAmt : round2((metalValue * wastagePct) / 100);
  return round2(setting + wastageTotal + other - discount);
}

// ratePerGram is the rate of the pure metal; purityPercentage scales it to the piece's purity.
// Optionally accepts a caratRates map ({ 24, 18, 14 } per gram) so admin-set carat prices apply directly.
export function calculatePrice(product, ratePerGram, caratRates = null) {
  const {
    netWeight,
    purity,
    purityPercentage,
    makingCharge,
    stoneCharges = 0,
    additionalCharges,
    gstRate,
    sellingPrice,
    metalType,
    metalComponents,
  } = product;

  if (Array.isArray(metalComponents) && metalComponents.length > 0) {
    let metalValue = 0;
    let componentStoneCharges = 0;
    let componentMakingCharges = 0;
    let hasComponentMaking = false;

    for (const comp of metalComponents) {
      const compNet = Number(comp.netWeight ?? 0);
      const compCarat = comp.materialType === 'gold' ? parseCarat(comp.purity, comp.purityPercentage) : null;
      const liveGoldRate = compCarat && caratRates?.[compCarat] > 0 ? caratRates[compCarat] : null;

      let compBase = Number(comp.price ?? 0);
      if (!comp.isManualPriceOverride) {
        if (comp.useLiveRate && comp.materialType === 'gold') {
          const effectiveRate =
            liveGoldRate ?? (ratePerGram ? (ratePerGram * Number(comp.purityPercentage ?? purityPercentage ?? 91.6)) / 100 : 0);
          if (effectiveRate > 0 && compNet > 0) {
            compBase = round2(compNet * effectiveRate);
          }
        } else if (compBase <= 0 && compNet > 0 && Number(comp.ratePerUnit ?? 0) > 0) {
          compBase = round2(compNet * Number(comp.ratePerUnit));
        }
      }

      if (comp.materialType === 'diamond' || comp.materialType === 'gemstone' || comp.materialType === 'custom') {
        componentStoneCharges = round2(componentStoneCharges + compBase);
      } else {
        metalValue = round2(metalValue + compBase);
      }

      const mcVal = Number(comp.makingChargeValue ?? 0);
      if (mcVal > 0) {
        hasComponentMaking = true;
        const mcAmt =
          comp.makingChargeType === 'fixed'
            ? mcVal
            : comp.makingChargeType === 'per_gram'
              ? round2(compNet * mcVal)
              : round2((compBase * mcVal) / 100);
        componentMakingCharges = round2(componentMakingCharges + mcAmt);
      }
    }

    const makingCharges = hasComponentMaking
      ? componentMakingCharges
      : computeMakingCharge(makingCharge, metalValue, netWeight);
    const totalStoneCharges = componentStoneCharges > 0 ? componentStoneCharges : round2(stoneCharges);
    const extraCharges = computeAdditionalCharges(additionalCharges, metalValue);
    const taxableAmount = sellingPrice ?? Math.max(0, round2(metalValue + makingCharges + totalStoneCharges + extraCharges));
    const gst = round2((taxableAmount * gstRate) / 100);
    return {
      ratePerGram: caratRates?.[24] ?? ratePerGram,
      metalValue,
      makingCharges,
      stoneCharges: totalStoneCharges,
      fixedPrice: sellingPrice != null,
      taxableAmount,
      gstRate,
      gst,
      total: round2(taxableAmount + gst),
    };
  }

  const carat = metalType === 'gold' ? parseCarat(purity, purityPercentage) : null;
  const directCaratRate = carat && caratRates?.[carat] > 0 ? caratRates[carat] : null;

  const metalValue = directCaratRate
    ? round2(netWeight * directCaratRate)
    : round2((netWeight * ratePerGram * purityPercentage) / 100);
  const makingCharges = computeMakingCharge(makingCharge, metalValue, netWeight);
  const extraCharges = computeAdditionalCharges(additionalCharges, metalValue);
  const taxableAmount = sellingPrice ?? Math.max(0, round2(metalValue + makingCharges + stoneCharges + extraCharges));
  const gst = round2((taxableAmount * gstRate) / 100);
  return {
    ratePerGram: directCaratRate ?? ratePerGram,
    metalValue,
    makingCharges,
    stoneCharges,
    fixedPrice: sellingPrice != null,
    taxableAmount,
    gstRate,
    gst,
    total: round2(taxableAmount + gst),
  };
}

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

// ratePerGram is the rate of the pure metal; purityPercentage scales it to the piece's purity.
// Optionally accepts a caratRates map ({ 24, 18, 14 } per gram) so admin-set carat prices apply directly.
export function calculatePrice(product, ratePerGram, caratRates = null) {
  const { netWeight, purity, purityPercentage, makingCharge, stoneCharges = 0, gstRate, sellingPrice, metalType } = product;
  const carat = metalType === 'gold' ? parseCarat(purity, purityPercentage) : null;
  const directCaratRate = carat && caratRates?.[carat] > 0 ? caratRates[carat] : null;

  const metalValue = directCaratRate
    ? round2(netWeight * directCaratRate)
    : round2((netWeight * ratePerGram * purityPercentage) / 100);
  const makingCharges = round2(
    makingCharge.type === 'percentage' ? (metalValue * makingCharge.value) / 100 : makingCharge.value,
  );
  const taxableAmount = sellingPrice ?? round2(metalValue + makingCharges + stoneCharges);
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

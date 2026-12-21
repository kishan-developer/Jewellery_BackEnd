export const TRACKING_TYPES = ['piece', 'quantity'];
export const MAKING_CHARGE_TYPES = ['fixed', 'percentage', 'per_gram'];
export const COMPONENT_MATERIAL_TYPES = ['gold', 'diamond', 'silver', 'platinum', 'gemstone', 'custom'];
export const COMPONENT_WEIGHT_UNITS = ['g', 'ct'];

// Default fineness per purity mark; a product can override it with its own purityPercentage.
export const PURITY_PERCENTAGES = {
  '24K': 99.9,
  '22K': 91.6,
  '18K': 75,
  '14K': 58.5,
  999: 99.9,
  950: 95,
  925: 92.5,
};

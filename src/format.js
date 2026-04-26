export function formatPriceEurKwh(eurPerMwh) {
  return {
    value: (eurPerMwh / 1000).toFixed(4),
    unit: 'EUR/kWh',
  };
}

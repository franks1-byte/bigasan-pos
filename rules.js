/* Bigasan POS rules: pure functions with no page access, so they can be tested with Node.
   In the browser they are available as window.BigasanRules. */
(function () {
  'use strict';

  const SACK_KG = 50;

  const kilos = (unit, qty) => (unit === 'sack' ? qty * SACK_KG : qty);
  const amount = (variety, unit, qty) => (unit === 'sack' ? qty * variety.sack : qty * variety.retail);

  /** Cost per kilo after a delivery, weighted by the kilos already on hand. */
  function averageCost(stockKg, avgCost, sacks, costPerSack) {
    const total = stockKg + sacks * SACK_KG;
    return total ? (stockKg * avgCost + sacks * costPerSack) / total : 0;
  }

  /** Why this quantity can't be added to the order, or '' when it can. */
  function quantityError(unit, qty, leftKg) {
    if (!(qty > 0)) return 'zero';
    if (unit === 'sack' && !Number.isInteger(qty)) return 'part-sack';
    return kilos(unit, qty) > leftKg ? 'stock' : '';
  }

  const api = { SACK_KG, kilos, amount, averageCost, quantityError };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.BigasanRules = api;
})();

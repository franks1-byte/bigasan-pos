/* Bigasan POS rules: pure functions with no page access, so they can be tested with Node.
   In the browser they are available as window.BigasanRules. */
(function () {
  'use strict';

  const SACK_KG = 50;

  const kilos = (unit, qty) => (unit === 'sack' ? qty * SACK_KG : qty);
  /** Whole centavos. Without this 0.1 + 0.2 style leftovers make an exact cash payment look short. */
  const centavos = n => Math.round((n + Number.EPSILON) * 100) / 100;
  const amount = (variety, unit, qty) => centavos(unit === 'sack' ? qty * variety.sack : qty * variety.retail);
  const orderTotal = lines => centavos(lines.reduce((sum, l) => sum + l.amount, 0));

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

  /** "  kuya   BOYET " and "Kuya Boyet" are the same person. */
  const nameKey = name => String(name).trim().replace(/\s+/g, ' ').toLowerCase();

  /** The spelling already on record for this customer, or the tidied new name. */
  function customerName(name, known) {
    const key = nameKey(name);
    return known.find(k => nameKey(k) === key) || String(name).trim().replace(/\s+/g, ' ');
  }

  /** Utang owed and paid per customer, highest balance first. */
  function balances(sales, payments) {
    const map = new Map();
    const account = name => {
      const key = nameKey(name);
      if (!map.has(key)) map.set(key, { name, owed: 0, paid: 0, history: [] });
      return map.get(key);
    };
    sales.filter(s => s.method === 'utang').forEach(s => {
      const a = account(s.customer);
      a.owed += s.total;
      a.history.push({ ts: s.ts, lines: s.lines, amt: s.total });
    });
    payments.forEach(p => {
      const a = account(p.customer);
      a.paid += p.amt;
      a.history.push({ ts: p.ts, lines: null, amt: -p.amt });
    });
    return [...map.values()].map(a => ({ ...a, bal: centavos(a.owed - a.paid) })).sort((a, b) => b.bal - a.bal);
  }

  /** Another variety that already uses this name (the report adds kilos up by name). */
  const duplicateVariety = (name, varieties, editingId) =>
    varieties.find(v => v.id !== editingId && nameKey(v.name) === nameKey(name));

  /** Figures for one day's report. Utang collected is money in, but not a new sale. */
  function daySummary(sales, payments) {
    const add = (list, f) => centavos(list.reduce((sum, x) => sum + f(x), 0));
    const lines = sales.flatMap(s => s.lines);
    const by = method => add(sales.filter(s => s.method === method), s => s.total);
    const total = add(sales, s => s.total);
    return {
      total,
      profit: centavos(total - add(lines, l => l.cost)),
      kilos: add(lines, l => l.kg),
      cash: by('cash'), gcash: by('gcash'), utang: by('utang'),
      collected: add(payments, p => p.amt),
    };
  }

  /** Rows to CSV text. Cells that a spreadsheet would run as a formula are made plain text. */
  function toCsv(rows) {
    const cell = v => {
      let s = String(v ?? '');
      if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    return rows.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
  }

  const salesRows = (sales, time) => [
    ['Time', 'Variety', 'Unit', 'Qty', 'Kilos', 'Amount', 'Payment', 'Customer', 'GCash ref'],
    ...sales.flatMap(s => s.lines.map(l => [time(s.ts), l.name, l.unit, l.qty, l.kg, l.amount, s.method, s.customer || '', s.ref || ''])),
  ];

  /** Reads a backup file's text. Returns the data, or throws with a message for the user. */
  function readBackup(text) {
    let d;
    try { d = JSON.parse(text); } catch (e) { throw new Error('That file is not a Bigasan POS backup.'); }
    const lists = ['varieties', 'sales', 'deliveries', 'payments'];
    if (!d || typeof d !== 'object' || !lists.every(k => Array.isArray(d[k]))) throw new Error('That file is not a Bigasan POS backup.');
    const number = Number.isFinite;
    const ok = d.varieties.every(v => v && typeof v.name === 'string' && /^[\w-]+$/.test(v.id) && [v.retail, v.sack, v.stockKg, v.avgCost].every(number))
      && d.sales.every(s => s && number(s.ts) && number(s.total) && Array.isArray(s.lines) && s.lines.every(l => l && number(l.kg) && number(l.amount) && number(l.cost)))
      && d.sales.every(s => ['cash', 'gcash'].includes(s.method) || (s.method === 'utang' && typeof s.customer === 'string'))
      && d.deliveries.every(x => x && number(x.ts) && number(x.sacks) && number(x.costPerSack))
      && d.payments.every(p => p && number(p.ts) && number(p.amt) && typeof p.customer === 'string');
    if (!ok) throw new Error('This backup is damaged, so nothing was changed.');
    return { store: String(d.store || 'Bigasan'), varieties: d.varieties, sales: d.sales, deliveries: d.deliveries, payments: d.payments };
  }

  const api = { SACK_KG, kilos, centavos, amount, orderTotal, averageCost, quantityError, nameKey, customerName, balances, duplicateVariety, daySummary, toCsv, salesRows, readBackup };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.BigasanRules = api;
})();

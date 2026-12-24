/* Bigasan POS — rice store sales, stock, utang and daily report.
   Data lives in localStorage on this device. */
(() => {
  'use strict';

  const KEY = 'bigasan-pos-v1';
  const rules = window.BigasanRules;
  const { SACK_KG } = rules;
  const LOW_KG = 25;

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const peso = n => '₱' + (Math.round(n * 100) / 100).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const kg = n => (Math.round(n * 100) / 100).toLocaleString('en-PH', { maximumFractionDigits: 2 }) + ' kg';
  const uid = () => Math.random().toString(36).slice(2, 9);
  const dayKey = d => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
  const time = d => new Date(d).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' });
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- storage ---------- */
  function seed() {
    const v = (name, retail, sack, stockKg, sackCost) => ({ id: uid(), name, retail, sack, stockKg, avgCost: sackCost / SACK_KG });
    const varieties = [
      v('Dinorado', 62, 3000, 120, 2700),
      v('Sinandomeng', 52, 2500, 200, 2250),
      v('Jasmine', 58, 2800, 80, 2550),
      v('Regular milled', 46, 2200, 300, 2000),
      v('Malagkit', 75, 3600, 18, 3300),
      v('Brown rice', 70, 3350, 40, 3050),
    ];
    const now = Date.now();
    const H = 3600e3;
    const line = (vr, unit, qty) => {
      const k = unit === 'sack' ? qty * SACK_KG : qty;
      const amount = unit === 'sack' ? qty * vr.sack : qty * vr.retail;
      return { vid: vr.id, name: vr.name, unit, qty, kg: k, amount, cost: k * vr.avgCost };
    };
    const sale = (ago, lines, method, extra = {}) => ({ id: uid(), ts: now - ago, lines, total: lines.reduce((a, l) => a + l.amount, 0), method, ...extra });
    const [din, sin, jas, reg] = varieties;
    const sales = [
      sale(26 * H, [line(sin, 'kg', 5), line(reg, 'kg', 3)], 'cash'),
      sale(25 * H, [line(din, 'sack', 1)], 'gcash', { ref: '1009283746512' }),
      sale(24 * H, [line(reg, 'kg', 10)], 'utang', { customer: 'Manang Lorna' }),
      sale(3 * H, [line(sin, 'kg', 3)], 'cash'),
      sale(2.5 * H, [line(jas, 'kg', 2), line(din, 'kg', 2)], 'cash'),
      sale(2 * H, [line(reg, 'kg', 5)], 'utang', { customer: 'Kuya Boyet' }),
      sale(1 * H, [line(sin, 'sack', 1)], 'gcash', { ref: '1009283799120' }),
    ];
    return {
      store: 'Bigasan ni Aling Nena',
      varieties,
      sales,
      deliveries: [
        { ts: now - 50 * H, vid: sin.id, name: sin.name, sacks: 4, costPerSack: 2250, supplier: 'Bukidnon Rice Mill' },
        { ts: now - 49 * H, vid: reg.id, name: reg.name, sacks: 6, costPerSack: 2000, supplier: 'NFA-accredited retailer' },
      ],
      payments: [{ ts: now - 20 * H, customer: 'Manang Lorna', amt: 200 }],
    };
  }
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) { /* storage blocked: fall back to demo data */ }
    return seed();
  }
  let DB;
  DB = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch (e) { /* ignore */ } }

  /* ---------- toast ---------- */
  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
  }

  /* ---------- tabs ---------- */
  function show(view) {
    $$('.tab').forEach(b => b.setAttribute('aria-selected', String(b.dataset.view === view)));
    $$('.view').forEach(s => s.classList.toggle('hidden', s.id !== 'view-' + view));
    render();
  }
  $$('.tab').forEach(b => b.addEventListener('click', () => show(b.dataset.view)));

  const byId = id => DB.varieties.find(v => v.id === id);

  /* ---------- cart ---------- */
  let cart = [];
  const reservedKg = vid => cart.filter(l => l.vid === vid).reduce((a, l) => a + l.kg, 0);

  function renderProducts() {
    $('#productGrid').innerHTML = DB.varieties.map(v => {
      const left = v.stockKg - reservedKg(v.id);
      const low = left < LOW_KG;
      return `<button class="product" type="button" data-id="${v.id}" ${left <= 0 ? 'disabled' : ''}>
        <span class="product-name">${esc(v.name)}</span>
        <span class="product-price">${peso(v.retail)} <small>/ kg</small></span>
        <span class="product-meta"><span>Sack ${peso(v.sack)}</span>
        <span class="badge ${low ? 'badge-low' : 'badge-ok'}">${left <= 0 ? 'Out of stock' : kg(left) + ' left'}</span></span>
      </button>`;
    }).join('');
  }
  $('#productGrid').addEventListener('click', e => {
    const b = e.target.closest('.product');
    if (b) openQty(b.dataset.id);
  });

  function renderCart() {
    const total = rules.orderTotal(cart);
    $('#cartLines').innerHTML = cart.map((l, i) => `<li class="cart-line">
      <span>${esc(l.name)}<small>${l.unit === 'sack' ? `${l.qty} sack${l.qty > 1 ? 's' : ''} (${kg(l.kg)})` : `${kg(l.kg)} × ${peso(l.amount / l.kg)}`}</small></span>
      <strong>${peso(l.amount)}</strong>
      <button class="icon-btn" type="button" data-i="${i}" aria-label="Remove ${esc(l.name)}">×</button>
    </li>`).join('');
    $('#cartEmpty').classList.toggle('hidden', cart.length > 0);
    $('#cartTotal').textContent = peso(total);
    $('#cartJump').classList.toggle('has-items', cart.length > 0 && !$('#view-sell').classList.contains('hidden'));
    $('#cartJumpCount').textContent = `View order · ${cart.length} item${cart.length === 1 ? '' : 's'}`;
    $('#cartJumpTotal').textContent = peso(total);
    updatePay();
  }
  $('#cartLines').addEventListener('click', e => {
    const b = e.target.closest('[data-i]');
    if (!b) return;
    cart.splice(+b.dataset.i, 1);
    renderCart(); renderProducts();
  });
  $('#clearCart').addEventListener('click', () => { cart = []; renderCart(); renderProducts(); });

  function method() { return $('input[name="pay"]:checked').value; }
  function updatePay() {
    const m = method();
    const total = rules.orderTotal(cart);
    $('#cashField').classList.toggle('hidden', m !== 'cash');
    $('#refField').classList.toggle('hidden', m !== 'gcash');
    $('#utangField').classList.toggle('hidden', m !== 'utang');
    const cash = +$('#cashIn').value || 0;
    const change = cash - total;
    $('#changeOut').textContent = cash ? (change >= 0 ? `Change: ${peso(change)}` : `Kulang pa ${peso(-change)}`) : 'Change: ₱0.00';
    let ok = cart.length > 0;
    if (m === 'cash') ok = ok && cash >= total;
    if (m === 'gcash') ok = ok && /^\d{13}$/.test($('#gcashRef').value.trim());
    if (m === 'utang') ok = ok && $('#utangName').value.trim().length > 1;
    $('#checkout').disabled = !ok;
  }
  $$('input[name="pay"]').forEach(r => r.addEventListener('change', updatePay));
  ['#cashIn', '#gcashRef', '#utangName'].forEach(s => $(s).addEventListener('input', updatePay));

  $('#checkout').addEventListener('click', () => {
    const m = method();
    const lines = cart.map(l => {
      const v = byId(l.vid);
      return { ...l, cost: l.kg * v.avgCost };
    });
    const total = rules.orderTotal(lines);
    const s = { id: uid(), ts: Date.now(), lines, total, method: m };
    if (m === 'gcash') s.ref = $('#gcashRef').value.trim();
    if (m === 'utang') s.customer = rules.customerName($('#utangName').value, balances().map(b => b.name));
    lines.forEach(l => { const v = byId(l.vid); v.stockKg = Math.max(0, Math.round((v.stockKg - l.kg) * 100) / 100); });
    DB.sales.push(s);
    save();
    const change = m === 'cash' ? (+$('#cashIn').value || 0) - total : 0;
    cart = [];
    $('#cashIn').value = ''; $('#gcashRef').value = ''; $('#utangName').value = '';
    $('input[name="pay"][value="cash"]').checked = true;
    render();
    toast(m === 'cash' ? `Sale saved · Sukli ${peso(change)}` : m === 'utang' ? `Utang recorded for ${s.customer}` : 'Sale saved · GCash');
  });

  /* ---------- quantity dialog ---------- */
  let qtyVar = null;
  function unit() { return $('input[name="unit"]:checked').value; }
  function openQty(id) {
    qtyVar = byId(id);
    $('#qtyTitle').textContent = `Add ${qtyVar.name}`;
    $('#qtyInfo').textContent = `${peso(qtyVar.retail)}/kg · Sack ${peso(qtyVar.sack)} · ${kg(qtyVar.stockKg - reservedKg(id))} available`;
    $('input[name="unit"][value="kg"]').checked = true;
    $('#qtyValue').value = 1;
    syncQty();
    $('#qtyDialog').showModal();
    $('#qtyValue').select();
  }
  function qtyCheck() {
    const u = unit();
    const q = +$('#qtyValue').value;
    const left = qtyVar.stockKg - reservedKg(qtyVar.id);
    const err = {
      zero: 'Enter a quantity above zero.',
      'part-sack': 'Sacks are sold whole. Use kilos for part of a sack.',
      stock: `Only ${kg(left)} left of ${qtyVar.name}.`,
    }[rules.quantityError(u, q, left)] || '';
    return { u, q, k: rules.kilos(u, q), err };
  }
  function syncQty() {
    const u = unit();
    $('#qtyLabel').textContent = u === 'sack' ? 'Sacks (50 kg each)' : 'Kilos';
    $('#qtyValue').step = u === 'sack' ? 1 : 0.25;
    $('#qtyValue').min = u === 'sack' ? 1 : 0.25;
    $('#quickKg').classList.toggle('hidden', u === 'sack');
    const { q, k, err } = qtyCheck();
    const amount = rules.amount(qtyVar, u, q);
    $('#qtyPreview').textContent = err ? '' : `${kg(k)} = ${peso(amount)}${u === 'sack' ? ` (saves ${peso(k * qtyVar.retail - amount)} vs per kilo)` : ''}`;
    $('#qtyError').textContent = err;
    $('#qtyAdd').disabled = !!err;
  }
  $$('input[name="unit"]').forEach(r => r.addEventListener('change', () => { $('#qtyValue').value = 1; syncQty(); }));
  $('#qtyValue').addEventListener('input', syncQty);
  $('#quickKg').addEventListener('click', e => {
    const b = e.target.closest('[data-kg]');
    if (!b) return;
    $('#qtyValue').value = b.dataset.kg;
    syncQty();
  });
  $('#qtyDialog').addEventListener('close', () => {
    if ($('#qtyDialog').returnValue !== 'add') return;
    const { u, q, k, err } = qtyCheck();
    if (err) return;
    const amount = rules.amount(qtyVar, u, q);
    const same = cart.find(l => l.vid === qtyVar.id && l.unit === u);
    if (same) { same.qty += q; same.kg += k; same.amount = rules.centavos(same.amount + amount); }
    else cart.push({ vid: qtyVar.id, name: qtyVar.name, unit: u, qty: q, kg: k, amount });
    renderCart(); renderProducts();
  });

  /* ---------- stock ---------- */
  function renderStock() {
    $('#stockRows').innerHTML = DB.varieties.map(v => {
      const margin = v.retail - v.avgCost;
      return `<tr>
        <td><strong>${esc(v.name)}</strong></td>
        <td class="num"><span class="badge ${v.stockKg < LOW_KG ? 'badge-low' : 'badge-ok'}">${kg(v.stockKg)}</span><br><small class="muted">${(v.stockKg / SACK_KG).toFixed(1)} sacks</small></td>
        <td class="num">${peso(v.avgCost)}</td>
        <td class="num">${peso(v.retail)}</td>
        <td class="num">${peso(v.sack)}</td>
        <td class="num">${peso(margin)} <small class="muted">(${v.retail ? Math.round(margin / v.retail * 100) : 0}%)</small></td>
        <td><div class="row-actions">
          <button class="btn btn-primary btn-sm" type="button" data-recv="${v.id}">Receive</button>
          <button class="btn btn-ghost btn-sm" type="button" data-edit="${v.id}">Edit prices</button>
        </div></td>
      </tr>`;
    }).join('');
    const log = DB.deliveries.slice().sort((a, b) => b.ts - a.ts).slice(0, 8);
    $('#deliveryLog').innerHTML = log.length ? log.map(d => `<li><span>${new Date(d.ts).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })} · ${esc(d.name)} · ${d.sacks} sack${d.sacks > 1 ? 's' : ''}${d.supplier ? ' · ' + esc(d.supplier) : ''}</span><strong>${peso(d.sacks * d.costPerSack)}</strong></li>`).join('') : '<li><span>No deliveries recorded yet.</span></li>';
  }
  let editing = null;
  $('#addVariety').addEventListener('click', () => {
    editing = null;
    $('#varTitle').textContent = 'Add variety';
    $('#vName').value = ''; $('#vRetail').value = ''; $('#vSack').value = '';
    $('#varDialog').showModal();
  });
  $('#stockRows').addEventListener('click', e => {
    const ed = e.target.closest('[data-edit]');
    const rc = e.target.closest('[data-recv]');
    if (ed) {
      editing = byId(ed.dataset.edit);
      $('#varTitle').textContent = `Edit ${editing.name}`;
      $('#vName').value = editing.name; $('#vRetail').value = editing.retail; $('#vSack').value = editing.sack;
      $('#varDialog').showModal();
    }
    if (rc) openRecv(rc.dataset.recv);
  });
  $('#varForm').addEventListener('submit', e => {
    if (e.submitter?.value !== 'save') return;
    const twin = rules.duplicateVariety($('#vName').value, DB.varieties, editing?.id);
    $('#vError').textContent = twin ? `${twin.name} is already on the list. Edit that one instead.` : '';
    if (twin) e.preventDefault();
  });
  $('#vName').addEventListener('input', () => { $('#vError').textContent = ''; });
  $('#varDialog').addEventListener('close', () => {
    $('#vError').textContent = '';
    if ($('#varDialog').returnValue !== 'save') return;
    const name = $('#vName').value.trim();
    const retail = +$('#vRetail').value; const sack = +$('#vSack').value;
    if (!name || !(retail > 0) || !(sack > 0)) return;
    if (editing) Object.assign(editing, { name, retail, sack });
    else DB.varieties.push({ id: uid(), name, retail, sack, stockKg: 0, avgCost: 0 });
    save(); render();
    const saved = editing ? 'Prices updated' : `${name} added — receive a delivery to stock it`;
    toast(sack > retail * SACK_KG ? `${saved}. Heads up: the sack price is higher than 50 kg at retail` : saved);
  });

  let recvVar = null;
  function openRecv(id) {
    recvVar = byId(id);
    $('#recvTitle').textContent = `Receive ${recvVar.name}`;
    $('#recvInfo').textContent = `On hand ${kg(recvVar.stockKg)} at ${peso(recvVar.avgCost)}/kg average.`;
    $('#rSacks').value = 1;
    $('#rCost').value = Math.round(recvVar.avgCost * SACK_KG) || '';
    $('#rSupplier').value = '';
    recvPreview();
    $('#recvDialog').showModal();
  }
  function recvPreview() {
    const s = +$('#rSacks').value || 0; const c = +$('#rCost').value || 0;
    const newKg = recvVar.stockKg + s * SACK_KG;
    const avg = rules.averageCost(recvVar.stockKg, recvVar.avgCost, s, c);
    $('#recvPreview').textContent = s && c ? `Total ${peso(s * c)} · new stock ${kg(newKg)} · new average ${peso(avg)}/kg` : '';
  }
  ['#rSacks', '#rCost'].forEach(s => $(s).addEventListener('input', recvPreview));
  $('#recvDialog').addEventListener('close', () => {
    if ($('#recvDialog').returnValue !== 'save') return;
    const sacks = Math.floor(+$('#rSacks').value); const cost = +$('#rCost').value;
    if (!(sacks > 0) || !(cost > 0)) return;
    const addKg = sacks * SACK_KG;
    recvVar.avgCost = rules.averageCost(recvVar.stockKg, recvVar.avgCost, sacks, cost);
    recvVar.stockKg += addKg;
    DB.deliveries.push({ ts: Date.now(), vid: recvVar.id, name: recvVar.name, sacks, costPerSack: cost, supplier: $('#rSupplier').value.trim() });
    save(); render();
    toast(`${sacks} sack${sacks > 1 ? 's' : ''} of ${recvVar.name} added`);
  });

  /* ---------- utang ---------- */
  const balances = () => rules.balances(DB.sales, DB.payments);
  const historyText = h => (h.lines ? h.lines.map(l => `${l.name} ${kg(l.kg)}`).join(', ') : 'Payment');
  function renderUtang() {
    const list = balances();
    const open = list.filter(m => m.bal > 0);
    $('#utangKpis').innerHTML = [
      ['Total receivable', peso(open.reduce((a, m) => a + m.bal, 0))],
      ['Customers with balance', open.length],
      ['Collected all time', peso(DB.payments.reduce((a, p) => a + p.amt, 0))],
    ].map(([k, v]) => `<div class="kpi"><small>${k}</small><strong>${v}</strong></div>`).join('');
    $('#customerList').innerHTML = list.map(m => `<option value="${esc(m.name)}">`).join('');
    $('#utangList').innerHTML = list.length ? list.map(m => `<article class="card utang-card">
      <div class="utang-top"><h2>${esc(m.name)}</h2><span class="utang-bal ${m.bal <= 0 ? 'paid' : ''}">${m.bal <= 0 ? 'Paid' : peso(m.bal)}</span></div>
      <ul class="log">${m.history.sort((a, b) => b.ts - a.ts).slice(0, 4).map(h => `<li><span>${new Date(h.ts).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })} · ${esc(historyText(h))}</span><strong>${h.amt < 0 ? '−' + peso(-h.amt) : peso(h.amt)}</strong></li>`).join('')}</ul>
      ${m.bal > 0 ? `<button class="btn btn-ghost btn-sm" type="button" data-pay="${esc(m.name)}">Record payment</button>` : ''}
    </article>`).join('') : '<p class="muted">No utang yet. Sales marked "Utang" show up here.</p>';
  }
  let payWho = null;
  $('#utangList').addEventListener('click', e => {
    const b = e.target.closest('[data-pay]');
    if (!b) return;
    payWho = balances().find(m => m.name === b.dataset.pay);
    $('#payTitle').textContent = `Payment from ${payWho.name}`;
    $('#payInfo').textContent = `Balance ${peso(payWho.bal)}`;
    $('#payAmt').value = ''; $('#payAmt').max = payWho.bal; $('#payError').textContent = '';
    $('#payDialog').showModal();
  });
  $('#payAmt').addEventListener('input', () => {
    const a = +$('#payAmt').value;
    $('#payError').textContent = a > payWho.bal ? `That is more than the ${peso(payWho.bal)} balance.` : '';
  });
  $('#payDialog').addEventListener('close', () => {
    if ($('#payDialog').returnValue !== 'save') return;
    const a = +$('#payAmt').value;
    if (!(a > 0) || a > payWho.bal) return;
    DB.payments.push({ ts: Date.now(), customer: payWho.name, amt: a });
    save(); render();
    toast(`${peso(a)} received from ${payWho.name}`);
  });

  /* ---------- report ---------- */
  function renderReport() {
    const day = $('#reportDate').value || dayKey(Date.now());
    const sales = DB.sales.filter(s => dayKey(s.ts) === day);
    const sum = rules.daySummary(sales, DB.payments.filter(p => dayKey(p.ts) === day));
    $('#reportKpis').innerHTML = [
      ['Sales', peso(sum.total)], ['Gross profit', peso(sum.profit)], ['Kilos sold', kg(sum.kilos)],
      ['Cash', peso(sum.cash)], ['GCash', peso(sum.gcash)], ['Utang', peso(sum.utang)], ['Utang collected', peso(sum.collected)],
    ].map(([k, v]) => `<div class="kpi"><small>${k}</small><strong>${v}</strong></div>`).join('');
    const per = {};
    sales.forEach(s => s.lines.forEach(l => { per[l.name] = (per[l.name] || 0) + l.kg; }));
    const max = Math.max(1, ...Object.values(per));
    const rows = Object.entries(per).sort((a, b) => b[1] - a[1]);
    $('#kiloBars').innerHTML = rows.length ? rows.map(([n, k]) => `<div class="bar-row"><span>${esc(n)}</span><div class="bar-track"><div class="bar-fill" style="width:${(k / max) * 100}%"></div></div><span class="num">${kg(k)}</span></div>`).join('') : '<p class="muted">No sales on this day.</p>';
    $('#salesLog').innerHTML = sales.length ? sales.slice().sort((a, b) => b.ts - a.ts).map(s => `<li><span>${time(s.ts)} · ${s.lines.map(l => esc(l.name)).join(', ')} · ${s.method === 'utang' ? 'Utang – ' + esc(s.customer) : s.method === 'gcash' ? 'GCash' : 'Cash'}</span><strong>${peso(s.total)}</strong></li>`).join('') : '<li><span>No sales on this day.</span></li>';
  }
  $('#reportDate').addEventListener('change', renderReport);
  function download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  $('#exportCsv').addEventListener('click', () => {
    const day = $('#reportDate').value || dayKey(Date.now());
    const sales = DB.sales.filter(s => dayKey(s.ts) === day);
    if (!sales.length) { toast('No sales on this day to download'); return; }
    download(`bigasan-sales-${day}.csv`, '\ufeff' + rules.toCsv(rules.salesRows(sales, time)), 'text/csv');
  });

  /* ---------- backup ---------- */
  $('#backupSave').addEventListener('click', () => download(`bigasan-backup-${dayKey(Date.now())}.json`, JSON.stringify(DB, null, 2), 'application/json'));
  $('#backupOpen').addEventListener('click', () => $('#backupFile').click());
  $('#backupFile').addEventListener('change', async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const data = rules.readBackup(await file.text());
      if (!confirm(`Replace everything here with this backup (${data.sales.length} sales, ${data.varieties.length} varieties)?`)) return;
      DB = data; cart = [];
      save(); render();
      toast('Backup restored');
    } catch (err) { toast(err.message); }
  });

  /* ---------- board ---------- */
  function renderBoard() {
    $('#boardTitle').textContent = 'Presyo sa Bugas Karon';
    $('#boardRows').innerHTML = DB.varieties.map(v => `<div class="board-row ${v.stockKg <= 0 ? 'out' : ''}">
      <span class="name">${esc(v.name)}${v.stockKg <= 0 ? ' · Out' : ''}</span>
      <span class="sack">Sako ${peso(v.sack)}</span>
      <span class="price">${peso(v.retail).replace('.00', '')}</span>
    </div>`).join('');
  }
  $('#fullscreen').addEventListener('click', () => {
    const b = $('#board');
    if (document.fullscreenElement) document.exitFullscreen();
    else if (b.requestFullscreen) b.requestFullscreen().catch(() => toast('Full screen is blocked here'));
  });

  /* ---------- render ---------- */
  function render() {
    $('#storeName').textContent = DB.store;
    $('#today').textContent = new Date().toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric' });
    renderProducts(); renderCart(); renderStock(); renderUtang(); renderReport(); renderBoard();
  }
  $('#reportDate').value = dayKey(Date.now());
  render();
})();

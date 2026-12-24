const test = require('node:test');
const assert = require('node:assert/strict');
const rules = require('../rules.js');

const rice = { retail: 52, sack: 2500 };

test('a sack is 50 kilos at the sack price', () => {
  assert.equal(rules.kilos('sack', 2), 100);
  assert.equal(rules.amount(rice, 'sack', 2), 5000);
  assert.equal(rules.amount(rice, 'kg', 3), 156);
});

test('average cost is weighted by kilos on hand', () => {
  assert.equal(rules.averageCost(50, 40, 1, 2500), 45);
  assert.equal(rules.averageCost(0, 0, 2, 2000), 40);
  assert.equal(rules.averageCost(0, 0, 0, 0), 0);
});

test('quantity checks', () => {
  assert.equal(rules.quantityError('kg', 0, 10), 'zero');
  assert.equal(rules.quantityError('sack', 0.5, 100), 'part-sack');
  assert.equal(rules.quantityError('sack', 1, 49), 'stock');
  assert.equal(rules.quantityError('kg', 10, 10), '');
});

test('exact cash is enough even with centavo prices', () => {
  assert.ok(45.1 * 3 + 58.3 > 193.6);               // plain math is off by a hair
  const lines = [{ amount: rules.amount({ retail: 45.1 }, 'kg', 3) }, { amount: 58.3 }];
  assert.equal(rules.orderTotal(lines), 193.6);
  assert.equal(rules.amount({ retail: 45.5 }, 'kg', 0.25), 11.38);
});

test('one utang account per customer, however the name is typed', () => {
  const sale = (customer, total) => ({ method: 'utang', customer, total, ts: 1, lines: [] });
  const list = rules.balances([sale('Kuya Boyet', 100), sale(' kuya  boyet', 50.5), { method: 'cash', total: 999 }], [{ customer: 'KUYA BOYET', amt: 30, ts: 2 }]);
  assert.equal(list.length, 1);
  assert.equal(list[0].name, 'Kuya Boyet');
  assert.equal(list[0].bal, 120.5);
  assert.equal(rules.customerName('manang  LORNA', ['Manang Lorna']), 'Manang Lorna');
  assert.equal(rules.customerName(' Aling  Nena ', []), 'Aling Nena');
});

test('variety names are unique', () => {
  const list = [{ id: 'a', name: 'Dinorado' }, { id: 'b', name: 'Jasmine' }];
  assert.equal(rules.duplicateVariety(' dinorado', list).id, 'a');
  assert.equal(rules.duplicateVariety('Dinorado', list, 'a'), undefined);   // editing itself
  assert.equal(rules.duplicateVariety('Malagkit', list), undefined);
});

test('day summary keeps utang payments apart from sales', () => {
  const line = (kg, cost) => ({ kg, cost });
  const s = rules.daySummary(
    [{ method: 'cash', total: 100, lines: [line(2, 80)] }, { method: 'utang', total: 50, lines: [line(1, 40)] }],
    [{ amt: 200 }]);
  assert.deepEqual(s, { total: 150, profit: 30, kilos: 3, cash: 100, gcash: 0, utang: 50, collected: 200 });
});

test('CSV export', () => {
  assert.equal(rules.toCsv([['a', 1.5], ['say "hi", ok', -2]]), 'a,1.5\r\n"say ""hi"", ok",-2\r\n');
  assert.equal(rules.toCsv([['=1+1']]), "'=1+1\r\n");
  const rows = rules.salesRows([{ ts: 5, method: 'utang', customer: 'Ana', lines: [{ name: 'Jasmine', unit: 'kg', qty: 2, kg: 2, amount: 116 }] }], t => `t${t}`);
  assert.deepEqual(rows[1], ['t5', 'Jasmine', 'kg', 2, 2, 116, 'utang', 'Ana', '']);
});

test('backup files are checked before they replace anything', () => {
  const good = {
    store: 'S',
    varieties: [{ id: 'a1', name: 'Jasmine', retail: 58, sack: 2800, stockKg: 10, avgCost: 51 }],
    sales: [{ ts: 1, method: 'cash', total: 58, lines: [{ kg: 1, amount: 58, cost: 51 }] }],
    deliveries: [], payments: [],
  };
  assert.deepEqual(rules.readBackup(JSON.stringify(good)), good);
  for (const bad of ['oops', 'null', '[]', '{"sales":[]}']) assert.throws(() => rules.readBackup(bad), /not a Bigasan POS backup/);
  for (const change of [{ varieties: [{ ...good.varieties[0], stockKg: null }] }, { varieties: [{ ...good.varieties[0], id: '"><b>' }] }, { sales: [{ ts: 1, method: 'card', total: 1, lines: [] }] }])
    assert.throws(() => rules.readBackup(JSON.stringify({ ...good, ...change })), /damaged/);
});

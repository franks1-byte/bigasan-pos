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

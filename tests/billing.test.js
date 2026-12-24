import { test } from 'node:test';
import assert from 'node:assert/strict';
import { billingStatus, extendYear, extraSeatPrice, monthsLeft, purchaseTotal } from '../src/utils/billing.js';

const d = (s) => new Date(`${s}T12:00:00`);

test('uzatma: bir yıl sonrası', () => {
  assert.deepEqual(extendYear(d('2027-01-10')), d('2028-01-10'));
  assert.deepEqual(extendYear(d('2028-02-29')), d('2029-02-28'));
});

test("ilk alış: 10'arlı paket, en az 20 öğrenci", () => {
  assert.equal(purchaseTotal(34), 15600);
  assert.equal(purchaseTotal(40), 15600);
  assert.equal(purchaseTotal(5), 7800);
  assert.equal(purchaseTotal('x'), 7800);
});

test('kalan ay: başlanan ay tam sayılır', () => {
  assert.equal(monthsLeft(d('2027-07-10'), d('2027-01-10')), 6);
  assert.equal(monthsLeft(d('2027-07-11'), d('2027-01-10')), 7);
  assert.equal(monthsLeft(d('2027-07-09'), d('2027-01-10')), 6);
  assert.equal(monthsLeft(d('2027-02-28'), d('2027-01-31')), 1);
  assert.equal(monthsLeft(d('2027-01-12'), d('2027-01-10')), 1);
  assert.equal(monthsLeft(d('2028-01-10'), d('2027-01-10')), 12);
  assert.equal(extraSeatPrice(d('2027-07-10'), d('2027-01-10')), 195);
});

test('süre: denemede ek süre yok, pakette 15 gün var', () => {
  const b = { seats: 20, activeIds: ['a'], validUntil: d('2027-01-10') };
  assert.equal(billingStatus({ ...b, plan: 'trial' }, d('2027-01-11')).closed, true);
  const paid = billingStatus({ ...b, plan: 'yearly' }, d('2027-01-11'));
  assert.deepEqual([paid.closed, paid.inGrace, paid.left], [false, true, 19]);
  assert.equal(billingStatus({ ...b, plan: 'yearly' }, d('2027-01-26')).closed, true);
});

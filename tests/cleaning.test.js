// Çalıştırma: node --test tests/cleaning.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activeAreas, receivers } from '../src/utils/cleaning.js';
import { jobAccess, jobRole } from '../src/utils/permissions.js';

const hire = (job, classes = []) => ({ role: jobRole(job), job, classes, ...jobAccess(job) });
const team = {
  k: { role: 'owner', classes: [] }, m: hire('Müdür'), b: hire('Baş Öğretmen'), o1: hire('Öğretmen', ['A']), y1: hire('Yardımcı Öğretmen', ['A']),
  o2: hire('Öğretmen', ['B']), t: hire('Temizlik Personeli'), t2: hire('Temizlik Personeli', ['A']), h: hire('Muhasebe'), a: hire('Aşçı')
};
const ids = (members, className) => receivers(members, className).map((m) => m.uid);
const without = (...uids) => Object.fromEntries(Object.entries(team).filter(([uid]) => !uids.includes(uid)));

test('ortak alan yalnızca kurucu ve müdüre gider', () => assert.deepEqual(ids(team, ''), ['k', 'm']));
test('sınıf yalnızca o sınıfın öğretmenlerine gider', () => {
  assert.deepEqual(ids(team, 'A'), ['o1', 'y1']);
  assert.deepEqual(ids(team, 'B'), ['o2']);
});
test('öğretmeni olmayan sınıfın bildirimi kaybolmaz', () => {
  assert.deepEqual(ids(team, 'C'), ['b']);
  assert.deepEqual(ids(without('b'), 'C'), ['k', 'm']);
});
test('temizlik takibi kapatılan müdüre bildirim gitmez', () => {
  const m = { ...team.m, perms: { ...team.m.perms, cleaning: 'none' } };
  assert.deepEqual(ids({ ...team, m }, ''), ['k']);
});
test('silinen sınıfın alanı gösterilmez', () => {
  assert.deepEqual(activeAreas([{ className: '' }, { className: 'A' }, { className: 'Z' }], ['A']), [{ className: '' }, { className: 'A' }]);
});

// Çalıştırma: node --test tests/permissions.test.js
import { readFileSync } from 'node:fs';
import { FIRM_ADMINS } from '../src/firm.js';
import { PHONE_CODE } from '../src/verification.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DELEGABLE_JOBS, JOB_NAMES, MODULES, allows, canManage, checkAccess, delegation, grantable, limitedAccess, jobAccess, jobRole, memberAccess, setLevel } from '../src/utils/permissions.js';

const check = (job, extra = {}) => checkAccess({ job, classes: ['A'], ...jobAccess(job), ...extra });

test('hazır görev yetkileri uyarısız ve kendi içinde tutarlıdır', () => {
  for (const job of JOB_NAMES) {
    assert.deepEqual(check(job), { errors: [], warnings: [] }, job);
    const { perms } = jobAccess(job);
    for (const { id, levels } of MODULES) {
      assert.ok(levels.includes(perms[id]), `${job} ${id}`);
      assert.deepEqual(setLevel(perms, id, perms[id]).perms, perms, `${job} ${id}`);
    }
  }
});

test('temizlik ve aşçı çocukların iletişim bilgisini göremez', () => {
  const open = (job) => MODULES.filter(({ id }) => jobAccess(job).perms[id] !== 'none').map((m) => m.id);
  assert.deepEqual(open('Temizlik Personeli'), ['announcements']);
  assert.deepEqual(open('Aşçı'), ['allergies', 'announcements', 'foodMenus']);
});

test('bağlı yetkiler birlikte açılır ve kapanır', () => {
  const none = jobAccess('Diğer').perms;
  const opened = setLevel(none, 'attendance', 'edit');
  assert.equal(opened.perms.students, 'view');
  assert.equal(opened.notes.length, 1);
  const closed = setLevel(jobAccess('Öğretmen').perms, 'students', 'none');
  assert.equal(closed.perms.attendance, 'none');
  assert.equal(closed.perms.dailyReports, 'none');
  assert.equal(setLevel(none, 'students', 'edit').perms.parents, 'edit');
  const lowered = setLevel(jobAccess('Müdür').perms, 'parents', 'none').perms;
  assert.equal(lowered.students, 'view');
});

test('hatalı seçimler uyarılır', () => {
  assert.equal(check('Öğretmen', { classes: [] }).errors.length, 1);
  assert.equal(check('Temizlik Personeli', { classes: [] }).errors.length, 0);
  assert.equal(check('').errors.length, 1);
  assert.equal(check('Öğretmen', { allClasses: true }).warnings.length, 1);
  assert.match(check('Temizlik Personeli', { perms: { ...jobAccess('Temizlik Personeli').perms, payments: 'view' } }).warnings[0], /Ödeme/);
  assert.match(check('Öğretmen', { perms: { ...jobAccess('Öğretmen').perms, attendance: 'view' } }).warnings[0], /işini tam yapamayabilir/);
  assert.match(check('Diğer', { perms: {} }).warnings.at(-1), /Hiçbir bölüm/);
});

test('yetki devri', () => {
  const as = (job, extra = {}) => ({ role: jobRole(job), job, classes: [], ...jobAccess(job), ...extra });
  const lead = as('Baş Öğretmen', { manages: delegation(['Temizlik Personeli', 'Aşçı']) });
  assert.ok(canManage(lead, as('Aşçı')));
  assert.ok(!canManage(lead, as('Öğretmen')));
  assert.ok(!canManage(lead, as('Müdür')));
  assert.ok(!canManage(lead, { role: 'owner' }));
  assert.ok(!canManage(lead, as('Aşçı', { manages: delegation(['Şoför']) })));
  assert.ok(!canManage(as('Müdür'), as('Aşçı')));
  assert.ok(canManage({ role: 'owner' }, lead));
  assert.ok(!DELEGABLE_JOBS.includes('Müdür'));
  const limit = lead.manages['Aşçı'];
  assert.deepEqual(limitedAccess('Aşçı', limit), jobAccess('Aşçı'));
  assert.ok(grantable(limit, 'foodMenus', 'edit') && !grantable(limit, 'payments', 'view') && grantable(limit, 'payments', 'view', 'view') && grantable(null, 'payments', 'edit'));
  assert.equal(limitedAccess('Aşçı', { perms: { foodMenus: 'view' } }).perms.foodMenus, 'view');
  assert.match(check('Şoför', { manages: lead.manages }).warnings.join(), /başkalarının yetkisini/);
  assert.equal(check('Müdür', { manages: delegation(['Aşçı']) }).warnings.length, 0);
});

test('üye yetkileri: kurucu her şey, yabancı hiçbir şey', () => {
  assert.ok(allows(memberAccess({ role: 'owner' }), 'team', 'edit'));
  assert.ok(!allows(memberAccess(undefined), 'announcements'));
  assert.ok(!allows(memberAccess({ role: 'manager' }), 'team'));
  assert.ok(!allows(memberAccess({ role: 'manager', perms: { payments: 'none' } }), 'payments'));
  assert.equal(jobRole('Müdür'), 'manager');
  assert.equal(jobRole('Aşçı'), 'teacher');
});

test('kurallardaki firma hesapları ve telefon onayı ayarı uygulamayla aynı', () => {
  const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
  assert.deepEqual([...rules.match(/request\.auth\.uid in \[([^\]]+)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]), FIRM_ADMINS);
  assert.equal(rules.match(/function phoneCodeOn\(\) \{ return (\w+); \}/)[1], String(PHONE_CODE));
});

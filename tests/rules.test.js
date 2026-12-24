/* global process */
// Çalıştırma: npm run test:rules (Java 11+ gerekir)
import { compose, deliverPatch, forwardPatch, hiddenDelivery, returnPatch, seenPatch, superiorOf } from '../src/utils/messaging.js';
import { FIRM_ADMINS } from '../src/firm.js';
import { PHONE_CODE } from '../src/verification.js';
import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, signInWithEmailAndPassword } from 'firebase/auth';
import {
  getFirestore, connectFirestoreEmulator, collection, doc, setDoc, getDoc, getDocs, updateDoc, deleteDoc,
  query, where, terminate, writeBatch, arrayUnion, arrayRemove, deleteField, serverTimestamp
} from 'firebase/firestore';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Yalnızca emülatörde çalışır: npm run test:rules');

const HOST = '127.0.0.1:8080';
const DAY = 86400000;
const inDays = (n) => new Date(Date.now() + n * DAY);
const run = Date.now();
const apps = [];
/** E-postası ve telefonu doğrulanmış hesap (gerçekte SMS koduyla oluşur) */
const makeUser = (fields) => fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/demo-ruyavip/accounts', {
  method: 'POST', headers: { Authorization: 'Bearer owner', 'content-type': 'application/json' }, body: JSON.stringify({ password: 'test1234', ...fields })
});
let phones = 0;
const client = async (name) => {
  phones += 1;
  const phone = `+90555${String(run % 1e5).padStart(5, '0')}${String(phones).padStart(2, '0')}`;
  const app = initializeApp({ apiKey: 'demo', projectId: 'demo-ruyavip' }, name);
  const db = getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  apps.push([app, db]);
  const email = `${name}-${run}@test.local`;
  let uid = null;
  if (name !== 'anon') {
    const auth = getAuth(app);
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    await makeUser({ email, phoneNumber: phone });
    uid = (await signInWithEmailAndPassword(auth, email, 'test1234')).user.uid;
  }
  return { db, uid, email, phone };
};
const denied = (promise) => assert.rejects(promise, { code: 'permission-denied' });

/** Emülatörde kuralları atlayan yönetici yazması (gerçekte sunucunun yapacağı iş) */
const serverSet = async (path, fields) => {
  const mask = Object.keys(fields).map((f) => `updateMask.fieldPaths=${f}`).join('&');
  const res = await fetch(`http://${HOST}/v1/projects/demo-ruyavip/databases/(default)/documents/${path}?${mask}`, {
    method: 'PATCH', headers: { Authorization: 'Bearer owner', 'content-type': 'application/json' }, body: JSON.stringify({ fields })
  });
  assert.equal(res.status, 200, await res.text());
};
const setBilling = (id, plan, seats, days) => serverSet(`billing/${id}`, {
  plan: { stringValue: plan }, seats: { integerValue: seats }, validUntil: { timestampValue: inDays(days).toISOString() }
});

/** Firma okulu satar, kurucu davetle açar */
const createInst = async (c, id, { inst = {}, bill = {}, invited = {} } = {}) => {
  const sale = writeBatch(firma.db);
  sale.set(doc(firma.db, 'billing', id), { plan: 'trial', seats: 50, activeIds: [], validUntil: inDays(14), ...bill });
  sale.set(doc(firma.db, 'ownerInvites', id), { institutionId: id, institutionName: 'Test', name: 'K', email: c.email, phone: c.phone, expiresAt: inDays(7), ...invited });
  await sale.commit();
  const b = writeBatch(c.db);
  b.set(doc(c.db, 'institutions', id), {
    name: 'Test', classes: ['A', 'B'], memberIds: [c.uid],
    members: { [c.uid]: { role: 'owner', classes: [], name: 'K', email: c.email, invite: id } }, ...inst
  });
  b.delete(doc(c.db, 'ownerInvites', id));
  return b.commit();
};
const TEACH = { students: 'view', allergies: 'view', attendance: 'edit', dailyReports: 'edit', announcements: 'view', foodMenus: 'view' };
const ALL = { students: 'edit', allergies: 'view', attendance: 'edit', dailyReports: 'edit', parents: 'edit', payments: 'edit', announcements: 'edit', foodMenus: 'edit', cleaning: 'view', staff: 'edit', settings: 'edit' };
const MANAGER = { role: 'manager', classes: [], job: 'Müdür', allClasses: true, perms: ALL };
const TEACHER = { role: 'teacher', classes: ['A'], job: 'Öğretmen', allClasses: false, perms: TEACH };
const invite = (c, id, code, who, extra = {}) => setDoc(doc(c.db, `institutions/${id}/invites/${code}`), {
  ...TEACHER, email: who.email, phone: who.phone, name: 'N', institutionName: 'Test', expiresAt: inDays(7), ...extra
});
const join = (c, id, code, extra = {}, keepInvite) => {
  const b = writeBatch(c.db);
  b.update(doc(c.db, 'institutions', id), {
    [`members.${c.uid}`]: { ...TEACHER, name: 'N', email: c.email, invite: code, ...extra },
    memberIds: arrayUnion(c.uid), lastChange: c.uid
  });
  if (!keepInvite) b.delete(doc(c.db, `institutions/${id}/invites/${code}`));
  return b.commit();
};
const student = (c, id, sid, { status = 'active', className = 'A', seat = status === 'active' ? 'add' : 'remove', update } = {}) => {
  const b = writeBatch(c.db);
  const ref = doc(c.db, `institutions/${id}/students/${sid}`);
  if (update) b.update(ref, { status }); else b.set(ref, { name: sid, className, status });
  if (seat) b.update(doc(c.db, 'billing', id), { activeIds: seat === 'add' ? arrayUnion(sid) : arrayRemove(sid) });
  return b.commit();
};
const attendance = (c, id, sid, className = 'A') =>
  setDoc(doc(c.db, `institutions/${id}/attendance/2026-12-22_${sid}`), { studentId: sid, className, date: '2026-12-22', status: 'present' });
const member = (c, id, uid, data) => updateDoc(doc(c.db, 'institutions', id), data
  ? { [`members.${uid}`]: data, lastChange: uid }
  : { [`members.${uid}`]: deleteField(), memberIds: arrayRemove(uid), lastChange: uid });

const I = `inst${run}`;
let owner, manager, teacher, other, anon, late, firma;
before(async () => {
  await makeUser({ localId: FIRM_ADMINS[0], email: 'firma@test.local' });
  firma = await client('firma-hesabi');
  await signInWithEmailAndPassword(getAuth(apps.at(-1)[0]), 'firma@test.local', 'test1234');
  [owner, manager, teacher, other, anon, late] = await Promise.all(['owner', 'manager', 'teacher', 'other', 'anon', 'late'].map(client));
  await createInst(owner, I);
  await invite(owner, I, 'm1', manager, MANAGER);
  await join(manager, I, 'm1', MANAGER);
  await invite(owner, I, 't1', teacher);
  await join(teacher, I, 't1');
  await student(owner, I, 'sA');
  await student(manager, I, 'sB', { className: 'B' });
  await setDoc(doc(owner.db, `institutions/${I}/careNotes/sA`), { name: 'sA', className: 'A', allergies: 'Fıstık' });
  await setDoc(doc(owner.db, `institutions/${I}/careNotes/sB`), { name: 'sB', className: 'B', allergies: 'Süt' });
});
/** Yeni bir hesabı verilen yetkiyle kuruma katar */
const hire = async (name, access) => {
  const c = await client(name);
  await invite(owner, I, `h-${name}`, c, access);
  await join(c, I, `h-${name}`, access);
  return c;
};
after(async () => { for (const [app, db] of apps) { await terminate(db); await deleteApp(app); } });

test('kurucu ve müdür tüm kayıtları yönetir', async () => {
  for (const c of [owner, manager]) {
    assert.equal((await getDocs(query(collection(c.db, 'institutions'), where('memberIds', 'array-contains', c.uid)))).size, 1);
    assert.equal((await getDocs(collection(c.db, `institutions/${I}/students`))).size, 2);
    await setDoc(doc(c.db, `institutions/${I}/payments/p1`), { amount: 1 });
    await getDocs(collection(c.db, `institutions/${I}/payments`));
    await updateDoc(doc(c.db, 'institutions', I), { name: 'Yeni ad' });
  }
});

test('kurum dışından kimse erişemez', async () => {
  for (const { db } of [other, anon]) {
    for (const path of [`institutions/${I}`, `billing/${I}`, `institutions/${I}/students/sA`, `institutions/${I}/foodMenus/x`]) await denied(getDoc(doc(db, path)));
    for (const path of ['institutions', 'billing', 'students', `institutions/${I}/students`, `institutions/${I}/invites`]) await denied(getDocs(collection(db, path)));
    await denied(updateDoc(doc(db, 'institutions', I), { name: 'x' }));
    await denied(setDoc(doc(db, `institutions/${I}/payments/x`), { amount: 1 }));
  }
});

test('çalışan yalnızca kendi sınıfını görür ve işler', async () => {
  const col = (name) => collection(teacher.db, `institutions/${I}/${name}`);
  assert.equal((await getDocs(query(col('students'), where('className', 'in', ['A'])))).size, 1);
  await denied(getDocs(col('students')));
  await denied(getDocs(query(col('students'), where('className', 'in', ['A', 'B']))));
  await denied(getDoc(doc(teacher.db, `institutions/${I}/students/sB`)));
  await attendance(teacher, I, 'sA');
  assert.equal((await getDocs(query(col('attendance'), where('date', '==', '2026-12-22'), where('className', 'in', ['A'])))).size, 1);
  assert.equal((await getDoc(doc(teacher.db, `institutions/${I}/dailyReports/yok`))).exists(), false);
  await denied(attendance(teacher, I, 'sB', 'B'));
  for (const name of ['payments', 'parents', 'staff', 'leaves', 'invites', 'announcements']) await denied(getDocs(col(name)));
  await getDocs(query(col('announcements'), where('status', '==', 'published')));
  await getDocs(col('foodMenus'));
  await denied(setDoc(doc(col('foodMenus'), 'x'), { date: 'x' }));
  await denied(student(teacher, I, 'sX'));
  await denied(updateDoc(doc(teacher.db, 'institutions', I), { name: 'x' }));
});

test('temizlik görevlisi yalnızca yayındaki duyuruyu görür', async () => {
  const c = await hire('temizlik', { role: 'teacher', job: 'Temizlik Personeli', classes: [], allClasses: false, perms: { announcements: 'view' } });
  const col = (name) => collection(c.db, `institutions/${I}/${name}`);
  await getDocs(query(col('announcements'), where('status', '==', 'published')));
  for (const name of ['students', 'careNotes', 'attendance', 'dailyReports', 'parents', 'payments', 'foodMenus', 'staff', 'leaves', 'invites', 'announcements']) await denied(getDocs(col(name)));
  for (const path of ['students/sA', 'careNotes/sA']) await denied(getDoc(doc(c.db, `institutions/${I}/${path}`)));
  for (const name of ['announcements', 'payments', 'foodMenus']) await denied(setDoc(doc(col(name), 'x'), { status: 'published' }));
  await denied(attendance(c, I, 'sA'));
});

test('temizlik: görevli yalnızca kendi alanını onaylar, bildirimi ilgili kişi görür', async () => {
  const job = { role: 'teacher', job: 'Temizlik Personeli', classes: [], allClasses: false, perms: { announcements: 'view' } };
  const c = await hire('temizlikci1', job);
  const c2 = await hire('temizlikci2', job);
  const tB = await hire('ogretmen-b', { ...TEACHER, classes: ['B'] });
  const area = (who, id, name, className, people) => setDoc(doc(who.db, `institutions/${I}/cleaningAreas/${id}`), { name, className, people });
  await area(owner, 'kor', 'Ana koridor', '', [c.uid, c2.uid]);
  await area(owner, 'sinA', 'A', 'A', [c.uid]);
  await area(owner, 'mut', 'Mutfak', '', [c2.uid]);
  await denied(area(manager, 'x', 'X', '', []));
  await denied(area(c, 'mut', 'Mutfak', '', [c.uid]));

  const areas = (who) => collection(who.db, `institutions/${I}/cleaningAreas`);
  assert.equal((await getDocs(query(areas(c), where('people', 'array-contains', c.uid)))).size, 2);
  await denied(getDocs(areas(c)));
  await denied(getDoc(doc(c.db, `institutions/${I}/cleaningAreas/mut`)));

  const logs = (who) => collection(who.db, `institutions/${I}/cleaningLogs`);
  let n = 0;
  const log = (who, areaId, areaName, className, extra = {}) => setDoc(doc(logs(who), `l${who.uid}${n++}`), {
    areaId, areaName, className, uid: who.uid, name: 'N', date: '2026-12-23', createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...extra });
  await log(c, 'kor', 'Ana koridor', '');
  await log(c2, 'kor', 'Ana koridor', '');
  await log(c, 'sinA', 'A', 'A');
  await denied(log(c, 'mut', 'Mutfak', '')); // atanmadığı alan
  await denied(log(teacher, 'sinA', 'A', 'A'));
  await denied(log(c, 'sinA', 'A', 'B')); // başka sınıfın öğretmenine
  await denied(log(c, 'kor', 'Mutfak', ''));
  await denied(log(c, 'kor', 'Ana koridor', '', { uid: c2.uid }));
  await denied(log(c, 'kor', 'Ana koridor', '', { name: 'Başkası' }));
  await denied(log(c, 'kor', 'Ana koridor', '', { createdAt: inDays(-1) })); // saat uydurulamaz
  await denied(updateDoc(doc(logs(c), `l${c.uid}0`), { date: '2026-12-01' }));
  await denied(deleteDoc(doc(logs(owner), `l${c.uid}0`)));

  assert.equal((await getDocs(query(logs(manager), where('date', '>=', '2026-12-17')))).size, 3);
  assert.equal((await getDocs(query(logs(c), where('uid', '==', c.uid), where('date', '==', '2026-12-23')))).size, 2);
  const byClass = (who, cls) => getDocs(query(logs(who), where('className', 'in', cls), where('date', 'in', ['2026-12-23', '2026-12-22'])));
  assert.equal((await byClass(teacher, ['A'])).size, 1);
  assert.equal((await byClass(tB, ['B'])).size, 0);
  await denied(byClass(tB, ['A']));
  await denied(byClass(teacher, ['']));
  await denied(getDocs(logs(teacher)));
  await denied(byClass(c, ['A']));
  await member(owner, I, c.uid, null);
  await denied(log(c, 'kor', 'Ana koridor', '')); // işten ayrılan
});

test('yetki devri: yalnızca devredilen görevde ve otomatik yetki sınırında', async () => {
  const NEWS = { announcements: 'view' };
  const cleaner = { role: 'teacher', job: 'Temizlik Personeli', classes: [], allClasses: false, perms: NEWS };
  const max = { 'Temizlik Personeli': { allClasses: false, perms: { announcements: 'view', foodMenus: 'view' } }, 'Öğretmen': { allClasses: false, perms: TEACH } };
  const lead = await hire('zumre', { ...TEACHER, job: 'Zümre Öğretmeni', manages: max }); // sınıfı: A
  const c = await hire('d-temizlik', cleaner);
  const cook = await hire('d-asci', { ...cleaner, job: 'Aşçı' });
  const rec = (who, extra = {}) => ({ ...cleaner, name: 'N', email: who.email, invite: `h-${who.name}`, ...extra });
  const change = (by, who, name, extra) => member(by, I, who.uid, rec(who, { invite: `h-${name}`, ...extra }));

  // yapabildikleri
  await change(lead, c, 'd-temizlik', { perms: { announcements: 'none' } });
  await change(lead, c, 'd-temizlik', { perms: { announcements: 'view', foodMenus: 'view' } });
  await change(lead, c, 'd-temizlik', { job: 'Öğretmen', classes: ['A'], perms: TEACH });
  await change(lead, c, 'd-temizlik', {});
  const n1 = await client('d-yeni');
  await invite(lead, I, 'dy', n1, cleaner);
  await getDocs(query(collection(lead.db, `institutions/${I}/invites`), where('job', 'in', Object.keys(max))));
  await denied(getDocs(collection(lead.db, `institutions/${I}/invites`)));
  await join(n1, I, 'dy', cleaner);
  await member(lead, I, n1.uid, null);

  // yapamadıkları
  await denied(change(lead, c, 'd-temizlik', { perms: { announcements: 'edit' } }));
  await denied(change(lead, c, 'd-temizlik', { perms: { payments: 'view' } }));
  await denied(change(lead, c, 'd-temizlik', { allClasses: true }));
  await denied(change(lead, c, 'd-temizlik', { job: 'Öğretmen', classes: ['B'], perms: TEACH }));
  await denied(change(lead, c, 'd-temizlik', { job: 'Aşçı' }));
  await denied(change(lead, c, 'd-temizlik', { job: 'Aşçı', perms: {} }));
  await denied(change(lead, c, 'd-temizlik', { job: 'Uydurma', perms: {} }));
  await denied(change(lead, c, 'd-temizlik', { role: 'manager' }));
  await denied(change(lead, c, 'd-temizlik', { role: 'owner' }));
  await denied(change(lead, c, 'd-temizlik', { manages: max }));
  await denied(change(lead, c, 'd-temizlik', { email: 'baska@test.local' }));
  await denied(change(lead, cook, 'd-asci', { job: 'Aşçı', perms: {} })); // devredilmemiş görev
  await denied(member(lead, I, cook.uid, null));
  await denied(member(lead, I, manager.uid, null));
  await denied(member(lead, I, owner.uid, null));
  await denied(member(lead, I, lead.uid, { ...TEACHER, job: 'Öğretmen', name: 'N', email: lead.email, invite: 'h-zumre' })); // kendisi
  await denied(invite(lead, I, 'dz', n1, { ...cleaner, job: 'Aşçı' }));
  await denied(invite(lead, I, 'dz', n1, { ...cleaner, job: 'Aşçı', perms: {} }));
  await denied(invite(lead, I, 'dz', n1, { ...cleaner, perms: { students: 'view' } }));
  await denied(invite(lead, I, 'dz', n1, { ...cleaner, manages: max }));
  await denied(invite(c, I, 'dz', n1, cleaner)); // devir almamış kişi
  await denied(invite(manager, I, 'dz', n1, cleaner));

  // kurucunun verdiği fazlalık korunabilir ama yenisi eklenemez
  await change(owner, c, 'd-temizlik', { perms: { payments: 'view' } });
  await change(lead, c, 'd-temizlik', { perms: { payments: 'view', announcements: 'view' } });
  await denied(change(lead, c, 'd-temizlik', { perms: { payments: 'edit' } }));
  // kendisi yetki dağıtan kişiye dokunulamaz; devir geri alınınca biter
  await change(owner, c, 'd-temizlik', { manages: max });
  await denied(change(lead, c, 'd-temizlik', {}));
  await change(owner, c, 'd-temizlik', { manages: {} });
  await member(owner, I, lead.uid, { ...TEACHER, job: 'Zümre Öğretmeni', name: 'N', email: lead.email, invite: 'h-zumre', manages: {} });
  await denied(change(lead, c, 'd-temizlik', {}));
  await denied(member(owner, I, c.uid, rec(c, { manages: { 'Müdür': { allClasses: true, perms: ALL } } })));
});

test('firma: okulu açar, paketi yönetir, okul kayıtlarını göremez', async () => {
  const firm = firma;
  const [boss, thief] = await Promise.all(['f-kurucu', 'f-yabanci'].map(client));
  const id = 'satilan';
  const plan = { plan: 'yearly', seats: 30, activeIds: [], validUntil: inDays(365) };
  const inv = { institutionId: id, institutionName: 'Rüya', name: 'B', email: boss.email, phone: boss.phone, expiresAt: inDays(7) };
  const sell = (c, bill = {}) => {
    const b = writeBatch(c.db);
    b.set(doc(c.db, 'customers', id), { name: 'Rüya', ownerName: 'B', ownerEmail: boss.email, source: 'sale' });
    b.set(doc(c.db, 'billing', id), { ...plan, ...bill });
    b.set(doc(c.db, 'ownerInvites', 'kod'), inv);
    return b.commit();
  };
  await denied(sell(thief));
  await denied(sell(owner));
  await denied(sell(firm, { seats: 35 })); // yalnız 10'arlı
  await sell(firm);

  const open = (c, { code = 'kod', name = 'Rüya', keep, member = {} } = {}) => {
    const b = writeBatch(c.db);
    b.set(doc(c.db, 'institutions', id), { name, classes: [], memberIds: [c.uid], members: { [c.uid]: { role: 'owner', classes: [], name: 'B', email: c.email, invite: code, ...member } } });
    if (!keep) b.delete(doc(c.db, 'ownerInvites', code));
    return b.commit();
  };
  await denied(open(thief)); // başkasının e-postasına gönderilmiş
  await denied(setDoc(doc(thief.db, 'institutions', id), { name: 'Rüya', classes: [], memberIds: [thief.uid], members: { [thief.uid]: { role: 'owner', classes: [], name: 'x', email: thief.email } } }));
  await denied(open(boss, { name: 'Başka' }));
  await denied(open(boss, { keep: true }));
  await open(boss);
  await getDoc(doc(boss.db, 'billing', id));

  // okul kendi paketini büyütemez, firma büyütür
  await denied(updateDoc(doc(boss.db, 'billing', id), { seats: 100 }));
  await updateDoc(doc(firm.db, 'billing', id), { seats: 40, validUntil: inDays(700) });
  await denied(updateDoc(doc(firm.db, 'billing', id), { seats: 45 }));
  await denied(updateDoc(doc(firm.db, 'billing', id), { activeIds: ['x'] }));
  await denied(deleteDoc(doc(firm.db, 'billing', id)));
  await denied(setDoc(doc(firm.db, 'ownerInvites', 'kod2'), inv)); // açılmış okul yeniden devredilemez
  for (const c of ['customers', 'billing', 'ownerInvites']) {
    await getDocs(collection(firm.db, c));
    await denied(getDocs(collection(boss.db, c)));
  }
  // firma okulun içini göremez
  for (const p of [`institutions/${id}`, `institutions/${I}`, `institutions/${I}/students/sA`, `institutions/${I}/messages/p1`]) await denied(getDoc(doc(firm.db, p)));
  for (const p of ['institutions', `institutions/${id}/students`, `institutions/${id}/parents`]) await denied(getDocs(collection(firm.db, p)));

  // --- destek izni: süreli, yalnızca okuma ---
  const members = (await getDoc(doc(owner.db, 'institutions', I))).data().members;
  const teacher = Object.keys(members).find((u) => members[u].job === 'Öğretmen' && members[u].perms && members[u].classes.join() === 'A');
  const permit = (c, uid, extra = {}) => setDoc(doc(c.db, 'supportAccess', I), { uid, kind: 'staff', name: 'N', institutionName: 'Test', until: inDays(1), openedAt: null, ...extra });
  const pupils = (c, ...w) => getDocs(query(collection(c.db, `institutions/${I}/students`), ...w));
  await denied(permit(firm, owner.uid)); // firma kendine izin veremez
  await denied(permit(manager, owner.uid));
  await denied(permit(owner, 'olmayan'));
  await denied(permit(owner, teacher, { until: inDays(5) }));
  await permit(owner, teacher);
  await denied(getDoc(doc(thief.db, 'supportAccess', I)));
  await denied(getDoc(doc(thief.db, 'institutions', I)));
  await updateDoc(doc(firm.db, 'supportAccess', I), { openedAt: serverTimestamp() });
  await denied(updateDoc(doc(firm.db, 'supportAccess', I), { until: inDays(2) }));
  await getDoc(doc(firm.db, 'institutions', I));
  await pupils(firm, where('className', 'in', ['A']));
  await denied(pupils(firm)); // öğretmen gibi: yalnız kendi sınıfı
  await denied(getDocs(collection(firm.db, `institutions/${I}/payments`)));
  await permit(owner, owner.uid);
  await pupils(firm);
  await getDocs(collection(firm.db, `institutions/${I}/announcements`));
  // kurucu ekranında bile yazamaz; mesaj, davet kodu ve veli hesapları kapalı
  for (const p of ['students/sA', 'payments/yeni', 'announcements/yeni', 'attendance/yeni', 'childCards/sA', 'cleaningAreas/yeni', 'parents/yeni']) {
    await denied(setDoc(doc(firm.db, `institutions/${I}/${p}`), { name: 'x', className: 'A', studentId: 'sA', status: 'active', people: [] }));
  }
  await denied(updateDoc(doc(firm.db, 'institutions', I), { name: 'x' }));
  await denied(getDocs(query(collection(firm.db, `institutions/${I}/messages`), where('month', 'in', ['2026-12']))));
  for (const p of ['messages', 'invites', 'guardians', 'guardianInvites']) await denied(getDocs(collection(firm.db, `institutions/${I}/${p}`)));
  await denied(getDocs(collection(firm.db, `institutions/${id}/students`))); // izin yalnız o okula
  // yazışma: yalnız firma ve kurucu, herkes kendi adına
  const chat = (c, from, extra = {}) => setDoc(doc(collection(c.db, `supportAccess/${I}/chat`)), { from, uid: c.uid, name: 'N', body: 'Merhaba', createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...extra });
  const boundFirm = { db: firm.db, uid: FIRM_ADMINS[0] };
  const readChat = (c) => getDocs(collection(c.db, `supportAccess/${I}/chat`));
  await chat(boundFirm, 'firm');
  await chat(owner, 'school');
  await denied(chat(boundFirm, 'school'));
  await denied(chat(owner, 'firm'));
  await denied(chat(manager, 'school'));
  await denied(chat(owner, 'school', { uid: 'baska' }));
  await denied(chat(owner, 'school', { body: 'x'.repeat(1001) }));
  await denied(readChat(manager));
  assert.equal((await readChat(firm)).size, 2);
  const line = (await readChat(owner)).docs[0].ref;
  await denied(updateDoc(line, { body: 'x' }));
  await denied(deleteDoc(line));
  // süre dolunca ve kurucu kapatınca
  await serverSet(`supportAccess/${I}`, { until: { timestampValue: inDays(-0.001).toISOString() } });
  await denied(pupils(firm));
  await permit(owner, owner.uid);
  await pupils(firm);
  await deleteDoc(doc(owner.db, 'supportAccess', I));
  await denied(pupils(firm));
  await denied(readChat(firm));
  await denied(chat(boundFirm, 'firm'));
  await denied(chat(owner, 'school'));
});

test('veli ve mesajlar: yalnız kendi çocuğu, onay zinciri, hazır bildirim', async () => {
  const path = (p) => `institutions/${I}/${p}`;
  const day = '2026-12-23';
  const now = serverTimestamp;
  const perms = { perms: {}, classes: [], allClasses: false, role: 'teacher' };
  const lead = await hire('m-bas', { ...TEACHER, job: 'Baş Öğretmen', allClasses: true, manages: { 'Öğretmen': { allClasses: false, perms: TEACH } } });
  const t = await hire('m-ogretmen', TEACHER);
  const guard = await hire('m-guvenlik', { ...perms, job: 'Güvenlik' });
  const [mom, dad, alien] = await Promise.all(['m-anne', 'm-baba', 'm-yabanci'].map(client));

  // --- davet ve hesap ---
  await setDoc(doc(owner.db, path('portal/config')), { name: 'Test', open: { attendance: true, announcements: true, messages: true }, inbox: '' });
  for (const s of ['sA', 'sB']) await setDoc(doc(owner.db, path(`childCards/${s}`)), { studentId: s, name: s, className: s[1] });
  const inv = (c, extra) => ({ name: 'Veli', email: c.email, relation: 'Anne', children: ['sA'], canMessage: true, ...extra });
  const gInvite = (by, code, c, extra) => setDoc(doc(by.db, path(`guardianInvites/${code}`)), { ...inv(c, extra), phone: c.phone, institutionName: 'Test', expiresAt: inDays(7) });
  const accept = (c, code, extra) => {
    const b = writeBatch(c.db);
    b.set(doc(c.db, path(`guardians/${c.uid}`)), { ...inv(c), invite: code, ...extra });
    b.set(doc(c.db, 'users', c.uid), { guardianOf: arrayUnion(I) }, { merge: true });
    b.delete(doc(c.db, path(`guardianInvites/${code}`)));
    return b.commit();
  };
  await denied(gInvite(manager, 'g1', mom));
  await gInvite(owner, 'g1', mom);
  await gInvite(owner, 'g2', dad, { relation: 'Baba', canMessage: false });
  await denied(accept(alien, 'g1', { email: mom.email }));
  await denied(accept(mom, 'g1', { children: ['sA', 'sB'] }));
  await denied(accept(dad, 'g2', { relation: 'Baba', canMessage: true }));
  await accept(mom, 'g1');
  await accept(dad, 'g2', { relation: 'Baba', canMessage: false });
  await denied(updateDoc(doc(mom.db, path(`guardians/${mom.uid}`)), { children: ['sA', 'sB'] }));
  await denied(getDoc(doc(mom.db, path(`guardians/${dad.uid}`))));

  // --- velinin gördükleri ---
  const byChild = (c, name, s) => getDocs(query(collection(c.db, path(name)), where('studentId', '==', s), where('date', 'in', ['2026-12-22', day])));
  await setDoc(doc(owner.db, path('announcements/v1')), { status: 'published', targetAudience: ['Tüm Veliler'], date: day });
  await setDoc(doc(owner.db, path('announcements/p1')), { status: 'published', targetAudience: ['Tüm Personel'], date: day });
  await byChild(mom, 'attendance', 'sA');
  assert.equal((await getDocs(query(collection(mom.db, path('childCards')), where('studentId', 'in', ['sA'])))).size, 1);
  const news = await getDocs(query(collection(mom.db, path('announcements')), where('status', '==', 'published'), where('targetAudience', 'array-contains-any', ['Tüm Veliler', 'A'])));
  assert.ok(news.docs.some((d) => d.id === 'v1') && !news.docs.some((d) => d.id === 'p1'));
  await denied(byChild(mom, 'attendance', 'sB'));
  await denied(byChild(mom, 'dailyReports', 'sA')); // kurucu açmadı
  await denied(getDocs(query(collection(mom.db, path('payments')), where('studentId', '==', 'sA'))));
  await denied(getDocs(collection(mom.db, path('announcements'))));
  for (const p of ['', 'students/sA', 'childCards/sB', 'staff/x', 'careNotes/sA']) await denied(getDoc(doc(mom.db, p ? path(p) : `institutions/${I}`)));
  await denied(byChild(alien, 'attendance', 'sA'));

  // --- mesaj yazma ---
  const who = (c, label) => ({ uid: c.uid, name: 'N', label });
  const members = (await getDoc(doc(owner.db, 'institutions', I))).data().members;
  const at = (c, id) => doc(c.db, path(`messages/${id}`));
  const stamp = { createdAt: now(), updatedAt: now() };
  const write = (c, id, args, extra) => setDoc(at(c, id), { ...compose({ side: 'staff', me: who(c), body: 'Merhaba', day, now: now(), ...args }), ...stamp, ...extra });
  const read = async (c, id) => (await getDoc(at(c, id))).data();
  const toA = { target: 'student', studentId: 'sA', studentName: 'sA', className: 'A' };
  const toGuard = { target: 'staff', targetUid: guard.uid, targetName: 'N' };

  assert.equal(superiorOf(members, t.uid), lead.uid);
  assert.equal(superiorOf(members, lead.uid), 'owner');
  await denied(write(t, 'x', { to: toA })); // onaysız gönderemez
  await denied(write(t, 'x', { to: toGuard }));
  await denied(write(t, 'x', { to: toA, holder: guard.uid })); // üstü olmayan birine onaylatamaz
  await denied(write(t, 'x', { to: toA, holder: 'owner' }, { fromName: 'Başkası' }));
  await denied(write(t, 'x', { to: toA, holder: 'owner' }, { viewers: [t.uid, guard.uid] }));
  await denied(write(t, 'x', { to: toA, holder: 'owner' }, { kind: 'staff' })); // kurucudan/müdürden türünü gizleyemez
  await denied(write(t, 'x', { to: toA, holder: 'owner' }, { createdAt: inDays(-1) }));
  await write(t, 'm1', { to: toA, holder: lead.uid });

  // --- onay zinciri ---
  const patch = (c, id, data) => updateDoc(at(c, id), { ...data, updatedAt: now() });
  let m1 = await read(t, 'm1');
  await denied(read(mom, 'm1')); // onaylanmadan veli göremez
  await denied(read(guard, 'm1'));
  await denied(read(manager, 'm1')); // kurucu açmadıysa müdür göremez
  await denied(patch(t, 'm1', deliverPatch(m1, who(t), toA, now())));
  await denied(patch(lead, 'm1', deliverPatch(m1, who(lead), toA, now()))); // ara yetkili doğrudan gönderemez
  await denied(patch(lead, 'm1', { ...forwardPatch(m1, who(lead), 'owner', now()), body: 'değişti' })); // metin değişmez
  await denied(patch(lead, 'm1', { holder: 'owner' })); // iz bırakmadan işlem olmaz
  await denied(patch(lead, 'm1', forwardPatch(m1, { uid: owner.uid, name: 'K' }, 'owner', now())));
  await patch(lead, 'm1', forwardPatch(m1, who(lead), 'owner', now()));
  await denied(patch(lead, 'm1', returnPatch(m1, who(lead), 'geç', now())));
  m1 = await read(owner, 'm1');
  await patch(owner, 'm1', deliverPatch(m1, { uid: owner.uid, name: 'K' }, toA, now()));
  await denied(deleteDoc(at(owner, 'm1')));
  await denied(patch(owner, 'm1', { body: 'x' }));
  const inbox = (c) => getDocs(query(collection(c.db, path('messages')), where('studentId', 'in', ['sA']), where('target', '==', 'student'), where('status', '==', 'delivered')));
  assert.equal((await inbox(mom)).size, 1);
  assert.equal((await inbox(dad)).size, 1);
  await denied(inbox(alien));
  await denied(getDocs(query(collection(mom.db, path('messages')), where('studentId', 'in', ['sB']), where('target', '==', 'student'), where('status', '==', 'delivered'))));

  // --- veliden gelen ---
  const parent = (c, id, args, extra) => write(c, id, { side: 'parent', me: { uid: c.uid, name: 'Veli', label: 'Anne' }, to: { ...toA, target: 'office' }, type: 'request', ...args }, extra);
  await parent(mom, 'p1', { holder: 'owner' });
  await denied(parent(mom, 'x', {})); // doğrudan iletilemez
  await denied(parent(mom, 'x', { holder: t.uid })); // öğretmene doğrudan yazamaz
  await denied(parent(mom, 'x', { holder: 'owner', to: { target: 'office', studentId: 'sB', studentName: 'sB', className: 'B' } }));
  await denied(parent(dad, 'x', { holder: 'owner' })); // mesaj hakkı kapalı
  await denied(read(dad, 'p1')); // eşinin mesajını göremez
  await denied(read(t, 'p1'));
  const p1 = await read(owner, 'p1');
  await denied(patch(owner, 'p1', deliverPatch(p1, { uid: owner.uid, name: 'K' }, { target: 'student', studentId: 'sA' }, now())));
  await patch(owner, 'p1', deliverPatch(p1, { uid: owner.uid, name: 'K' }, { target: 'staff', targetUid: t.uid, targetName: 'N' }, now()));
  assert.equal((await read(t, 'p1')).body, 'Merhaba');
  await denied(read(guard, 'p1'));

  // --- hazır bildirim: onaysız, kurucu + müdür + sınıf öğretmeni ---
  await parent(dad, 'u1', { urgent: 'pickup', forDay: day });
  await denied(parent(dad, 'x', { urgent: 'uydurma' }));
  await denied(parent(dad, 'x', { urgent: 'pickup' }, { body: 'x'.repeat(401) }));
  await denied(write(t, 'x', { to: toA, urgent: 'pickup' }));
  const urgent = (c, cls) => getDocs(query(collection(c.db, path('messages')), where('urgent', '==', true), where('className', 'in', cls), where('day', 'in', [day])));
  assert.equal((await urgent(t, ['A'])).size, 1);
  await denied(urgent(t, ['B']));
  await denied(urgent(guard, ['A']));
  assert.equal((await getDocs(query(collection(manager.db, path('messages')), where('urgent', '==', true), where('day', 'in', [day])))).size, 1);
  await patch(t, 'u1', seenPatch(await read(t, 'u1'), who(t), now()));
  assert.equal(Object.keys((await read(dad, 'u1')).trail).length, 2);

  // --- kurucunun verdiği mesaj yetkileri ---
  const grant = (c, base, messaging) => updateDoc(doc(owner.db, 'institutions', I), { [`members.${c.uid}`]: { ...base, messaging }, lastChange: c.uid });
  await denied(updateDoc(doc(t.db, 'institutions', I), { [`members.${t.uid}`]: { ...members[t.uid], messaging: { direct: true } }, lastChange: t.uid }));
  await grant(manager, members[manager.uid], { sees: ['parent'] });
  const kinds = (k) => getDocs(query(collection(manager.db, path('messages')), where('kind', 'in', k), where('month', 'in', ['2026-12'])));
  assert.equal((await kinds(['parent'])).size, 3);
  await denied(kinds(['staff']));
  await grant(t, members[t.uid], { direct: true });
  await write(t, 'd1', { to: toGuard });
  assert.equal((await read(guard, 'd1')).status, 'delivered');
  await denied(write(t, 'x', { to: { target: 'staff', targetUid: alien.uid, targetName: 'y' } }));
  await write(t, 'd2', { to: { target: 'guardian', targetUid: mom.uid, targetName: 'Veli' } });
  assert.equal((await read(mom, 'd2')).status, 'delivered');
  await denied(read(dad, 'd2'));
  await updateDoc(doc(owner.db, path('portal/config')), { inbox: lead.uid });
  await denied(parent(mom, 'x', { holder: lead.uid, type: 'complaint' })); // şikayet doğrudan kurucuya
  await denied(parent(mom, 'x', { holder: lead.uid, type: 'uydurma' }));
  await parent(mom, 'p2', { holder: lead.uid });
  await patch(lead, 'p2', deliverPatch(await read(lead, 'p2'), who(lead), { target: 'staff', targetUid: t.uid, targetName: 'N' }, now()));
  await write(guard, 'g9', { to: { target: 'office' }, holder: 'owner' });
  await patch(owner, 'g9', returnPatch(await read(owner, 'g9'), { uid: owner.uid, name: 'K' }, 'Uygun değil', now()));
  assert.equal((await read(guard, 'g9')).status, 'returned');

  // --- ismi gizli iletim ---
  await denied(parent(mom, 'x', { holder: lead.uid, confidential: true })); // gizli mesaj yalnız kurucuya gider
  await parent(mom, 's1', { holder: 'owner', confidential: true });
  const boss = { uid: owner.uid, name: 'K' };
  const s1 = await read(owner, 's1');
  const hide = (to, change = {}, copyChange = {}) => {
    const { copy, patch: p } = hiddenDelivery(s1, boss, { targetUid: to.uid, targetName: 'N' }, 'Şikayet', 'c1', day, now());
    const b = writeBatch(owner.db);
    b.set(at(owner, 'c1'), { ...copy, ...stamp, ...copyChange });
    b.update(at(owner, 's1'), { ...p, ...change, updatedAt: now() });
    return b.commit();
  };
  await denied(patch(owner, 's1', deliverPatch(s1, boss, { target: 'staff', targetUid: t.uid, targetName: 'N' }, now()))); // açık isimle iletilemez
  await denied(patch(owner, 's1', { ...deliverPatch(s1, boss, { target: 'office' }, now()), copyId: 'yok' }));
  await denied(hide(manager)); // müdür veli mesajlarını zaten görüyor
  await denied(hide(t, {}, { className: 'A' }));
  await hide(t);
  await denied(read(t, 's1'));
  const c1 = await read(t, 'c1');
  assert.ok(!JSON.stringify(c1).includes(mom.uid) && !JSON.stringify(c1).includes('sA') && !JSON.stringify(c1).includes('s1'));

  // --- veli ekranı için destek izni: firma yalnız o velinin gördüğünü okur ---
  const firm = firma;
  await denied(byChild(firm, 'attendance', 'sA'));
  await setDoc(doc(owner.db, 'supportAccess', I), { uid: mom.uid, kind: 'parent', name: 'Veli', institutionName: 'Test', until: inDays(1), openedAt: null });
  await byChild(firm, 'attendance', 'sA');
  await getDoc(doc(firm.db, path(`guardians/${mom.uid}`)));
  await denied(byChild(firm, 'attendance', 'sB'));
  await denied(getDoc(doc(firm.db, path(`guardians/${dad.uid}`))));
  await denied(getDocs(collection(firm.db, path('students'))));
  await denied(inbox(firm));
  await denied(parent(firm, 'x', { urgent: 'absent', me: { uid: firm.uid, name: 'Veli', label: 'Anne' } }));
  await deleteDoc(doc(owner.db, 'supportAccess', I));
  await denied(byChild(firm, 'attendance', 'sA'));

  // --- velinin girişi kapatılınca ---
  await deleteDoc(doc(owner.db, path(`guardians/${mom.uid}`)));
  await denied(byChild(mom, 'attendance', 'sA'));
  await denied(read(mom, 'p1'));
});

test('aşçı menüyü ve alerjileri görür, öğrenci kartını göremez', async () => {
  const c = await hire('asci', { role: 'teacher', job: 'Aşçı', classes: [], allClasses: true, perms: { allergies: 'view', foodMenus: 'edit', announcements: 'view' } });
  const col = (name) => collection(c.db, `institutions/${I}/${name}`);
  assert.equal((await getDocs(col('careNotes'))).size, 2);
  await setDoc(doc(col('foodMenus'), '2026-12-22'), { date: '2026-12-22' });
  for (const name of ['students', 'parents', 'payments']) await denied(getDocs(col(name)));
  await denied(setDoc(doc(col('careNotes'), 'sA'), { name: 'sA', className: 'A', allergies: '' }));
});

test('muhasebe ödemeyi yönetir, öğrenciyi değiştiremez', async () => {
  const c = await hire('muhasebe', { role: 'teacher', job: 'Muhasebe', classes: [], allClasses: true, perms: { students: 'view', parents: 'view', payments: 'edit' } });
  await setDoc(doc(c.db, `institutions/${I}/payments/m1`), { amount: 5 });
  assert.ok((await getDocs(collection(c.db, `institutions/${I}/students`))).size >= 2);
  await denied(student(c, I, 'sM'));
  await denied(setDoc(doc(c.db, `institutions/${I}/parents/x`), { name: 'x' }));
  await denied(getDocs(collection(c.db, `institutions/${I}/attendance`)));
});

test('kurucu müdürün bölümünü kapatabilir, değişiklik hemen geçerlidir', async () => {
  const c = await hire('mudur2', MANAGER);
  await getDocs(collection(c.db, `institutions/${I}/payments`));
  await updateDoc(doc(c.db, 'institutions', I), { name: 'Müdür değiştirdi' });
  await member(owner, I, c.uid, { ...MANAGER, name: 'M', email: c.email, perms: { ...ALL, payments: 'none', settings: 'none', students: 'view' } });
  await denied(getDocs(collection(c.db, `institutions/${I}/payments`)));
  await denied(updateDoc(doc(c.db, 'institutions', I), { name: 'x' }));
  await denied(student(c, I, 'sZ'));
  await getDocs(collection(c.db, `institutions/${I}/students`));
});

test('yalnız görüntüleyen değiştiremez, öğretmen alerjiyi kendi sınıfında görür', async () => {
  const c = await hire('izleyen', { ...TEACHER, perms: { ...TEACH, attendance: 'view' } });
  await getDocs(query(collection(c.db, `institutions/${I}/attendance`), where('className', 'in', ['A'])));
  await denied(attendance(c, I, 'sA'));
  assert.equal((await getDocs(query(collection(c.db, `institutions/${I}/careNotes`), where('className', 'in', ['A'])))).size, 1);
  await denied(getDocs(collection(c.db, `institutions/${I}/careNotes`)));
});

test('sınıfıyla sınırlı kişi öğrenciyi başka sınıfa taşıyamaz', async () => {
  const c = await hire('sinifli', { ...TEACHER, perms: { ...TEACH, students: 'edit', parents: 'edit' } });
  await student(c, I, 'sS');
  await denied(student(c, I, 'sT', { className: 'B' }));
  await denied(updateDoc(doc(c.db, `institutions/${I}/students/sS`), { className: 'B' }));
  await denied(updateDoc(doc(c.db, `institutions/${I}/students/sB`), { name: 'x' }));
});

test('yetkisi onaylanmamış eski üye eski sınırlarıyla çalışır', async () => {
  const c = await hire('eski', TEACHER);
  const fields = { role: { stringValue: 'teacher' }, classes: { arrayValue: { values: [{ stringValue: 'A' }] } }, name: { stringValue: 'E' }, email: { stringValue: c.email } };
  const res = await fetch(`http://${HOST}/v1/projects/demo-ruyavip/databases/(default)/documents/institutions/${I}?updateMask.fieldPaths=${encodeURIComponent(`members.\`${c.uid}\``)}`, {
    method: 'PATCH', headers: { Authorization: 'Bearer owner', 'content-type': 'application/json' },
    body: JSON.stringify({ fields: { members: { mapValue: { fields: { [c.uid]: { mapValue: { fields } } } } } } })
  });
  assert.equal(res.status, 200, await res.text());
  await attendance(c, I, 'sA');
  await denied(getDocs(collection(c.db, `institutions/${I}/payments`)));
  await denied(getDocs(collection(c.db, `institutions/${I}/staff`)));
});

test('kimse kendi yetkisini yükseltemez', async () => {
  const boss = { ...MANAGER, role: 'owner', name: 'N', email: teacher.email };
  await denied(member(teacher, I, teacher.uid, boss));
  await denied(member(teacher, I, manager.uid, null));
  await denied(member(manager, I, manager.uid, boss));
  await denied(member(manager, I, owner.uid, null));
  await denied(member(manager, I, teacher.uid, { ...boss, role: 'manager' }));
  await denied(member(manager, I, teacher.uid, { ...TEACHER, name: 'N', email: teacher.email }));
  await denied(member(teacher, I, teacher.uid, { ...TEACHER, name: 'N', email: teacher.email, perms: ALL }));
  await denied(member(owner, I, teacher.uid, boss));
  await denied(member(owner, I, teacher.uid, { ...TEACHER, name: 'N', email: teacher.email, perms: { payments: 'hepsi' } }));
  await denied(member(owner, I, teacher.uid, { ...TEACHER, name: 'N', email: teacher.email, perms: { uydurma: 'edit' } }));
  await denied(member(owner, I, owner.uid, null));
  await denied(member(owner, I, other.uid, { ...boss, role: 'teacher' })); // davetsiz ekleme
  await denied(updateDoc(doc(owner.db, 'institutions', I), { memberIds: arrayUnion(other.uid), lastChange: other.uid }));
  await denied(invite(manager, I, 'x1', other));
  await denied(getDocs(collection(manager.db, `institutions/${I}/invites`)));
  await denied(invite(teacher, I, 'x2', other));
  await denied(invite(owner, I, 'x3', other, { role: 'owner' }));
  await member(owner, I, teacher.uid, { ...TEACHER, name: 'N2', email: teacher.email });
});

test('davet: yalnızca doğru e-posta, doğru yetki, tek kullanım, süresi içinde', async () => {
  await invite(owner, I, 'j1', late);
  await denied(join(other, I, 'j1'));
  await denied(join(other, I, 'j1', { email: late.email }));
  await denied(join(late, I, 'j1', { role: 'manager' }));
  await denied(join(late, I, 'j1', { classes: ['A', 'B'] }));
  await denied(join(late, I, 'j1', { perms: ALL }));
  await denied(join(late, I, 'j1', { allClasses: true }));
  await denied(join(late, I, 'j1', {}, true));
  await denied(deleteDoc(doc(late.db, `institutions/${I}/invites/j1`)));
  await serverSet(`institutions/${I}/invites/j1`, { expiresAt: { timestampValue: inDays(-1).toISOString() } });
  await denied(join(late, I, 'j1'));
  await invite(owner, I, 'j2', late);
  await join(late, I, 'j2');
  assert.equal((await getDoc(doc(owner.db, `institutions/${I}/invites/j2`))).exists(), false);
  await member(owner, I, late.uid, null); // çıkarılınca erişim biter
  await denied(getDoc(doc(late.db, 'institutions', I)));
  await denied(join(late, I, 'j2'));
});

test('kayıtlı olmayan kendi başına okul açamaz, telefonu tutmayan davet kullanamaz', async () => {
  const id = `yeni${run}`;
  const self = writeBatch(other.db);
  self.set(doc(other.db, 'institutions', 'kendi'), { name: 'Test', classes: [], memberIds: [other.uid], members: { [other.uid]: { role: 'owner', classes: [], name: 'K', email: other.email } } });
  self.set(doc(other.db, 'billing', 'kendi'), { plan: 'trial', seats: 50, activeIds: [], validUntil: inDays(14) });
  await denied(self.commit());
  await denied(createInst(other, `${id}a`, { inst: { name: '' } }));
  await denied(createInst(other, `${id}b`, { inst: { memberIds: [owner.uid] } }));
  if (PHONE_CODE) await denied(createInst(other, `${id}c`, { invited: { phone: '+905550000000' } })); // telefon başka
  await denied(createInst(other, `${id}d`, { invited: { phone: '' } }));
  await createInst(other, id);
  await denied(deleteDoc(doc(other.db, 'billing', id)));
  await denied(deleteDoc(doc(other.db, 'institutions', id)));
  for (const data of [{ seats: 500 }, { validUntil: inDays(365) }, { plan: 'yearly' }]) await denied(updateDoc(doc(other.db, 'billing', id), data));

  const p = await client('p-yeni');
  await denied(invite(owner, I, 'p0', p, { phone: '0532' }));
  await invite(owner, I, 'p1', p, { phone: '+905550000000' });
  if (PHONE_CODE) await denied(join(p, I, 'p1'));
  await invite(owner, I, 'p2', p);
  await join(p, I, 'p2');
  await member(owner, I, p.uid, null);
});

test('kayıt anahtarı: yalnızca kendi e-posta ve telefonu için', async () => {
  const key = (email, phone) => createHash('sha256').update(`${email}|${phone}`).digest('hex');
  const save = (c, id, data = {}) => setDoc(doc(c.db, 'registered', id), { createdAt: serverTimestamp(), ...data });
  await save(owner, key(owner.email, owner.phone));
  assert.equal((await getDoc(doc(anon.db, 'registered', key(owner.email, owner.phone)))).exists(), true);
  await denied(save(other, key(owner.email, owner.phone)));
  await denied(save(other, key(other.email, owner.phone)));
  await denied(save(other, key(other.email, other.phone), { not: 'x' }));
  await denied(getDocs(collection(other.db, 'registered')));
});

test('öğrenci hakkı aşılamaz', async () => {
  const id = `hak${run}`;
  await createInst(other, id);
  await setBilling(id, 'yearly', 2, 100);
  await denied(student(other, id, 's1', { seat: null }));
  await student(other, id, 's1');
  await student(other, id, 's2');
  await denied(student(other, id, 's3'));
  await student(other, id, 's3', { status: 'passive' });
  await denied(student(other, id, 's3', { update: true }));
  await denied(student(other, id, 's1', { status: 'passive', update: true, seat: null })); // pasif olan hak tutamaz
  await denied(deleteDoc(doc(other.db, `institutions/${id}/students/s1`)));
  // Hakkı listeden düşüp öğrenciyi aktif bırakmak işe yaramaz: kayıt girilemez
  await updateDoc(doc(other.db, 'billing', id), { activeIds: arrayRemove('s1') });
  await denied(attendance(other, id, 's1'));
  await updateDoc(doc(other.db, 'billing', id), { activeIds: arrayUnion('s1') });
  await student(other, id, 's1', { status: 'passive', update: true });
  await student(other, id, 's3', { update: true });
  await attendance(other, id, 's3');
});

test('kalabalık kurumda toplu yoklama tek seferde kaydolur', async () => {
  const id = `toplu${run}`;
  await createInst(other, id);
  const ids = Array.from({ length: 50 }, (_, i) => `s${i}`);
  const students = writeBatch(other.db);
  ids.forEach((s) => students.set(doc(other.db, `institutions/${id}/students/${s}`), { name: s, className: 'A', status: 'active' }));
  students.update(doc(other.db, 'billing', id), { activeIds: arrayUnion(...ids) });
  await students.commit();
  const batch = writeBatch(other.db);
  ids.forEach((s) => batch.set(doc(other.db, `institutions/${id}/attendance/2026-12-22_${s}`), { studentId: s, className: 'A', date: '2026-12-22', status: 'present' }));
  await batch.commit();
  await denied(student(other, id, 's50')); // denemede 50 sınırı
});

test('süre bitince kayıtlar okunur ama eklenemez', async () => {
  const id = `sure${run}`;
  await createInst(other, id);
  await student(other, id, 's1');
  await setBilling(id, 'yearly', 20, -10); // ek süre içinde
  await student(other, id, 's2');
  for (const [plan, days] of [['yearly', -16], ['trial', -1]]) {
    await setBilling(id, plan, 20, days);
    await getDocs(collection(other.db, `institutions/${id}/students`));
    await denied(student(other, id, 's9'));
    await denied(attendance(other, id, 's1'));
    await denied(setDoc(doc(other.db, `institutions/${id}/payments/p`), { amount: 1 }));
  }
  await student(other, id, 's2', { status: 'passive', update: true }); // yenilemeden önce sayı düşürülebilir
});

test('profil yalnızca sahibine açık', async () => {
  await getDoc(doc(other.db, 'users', other.uid));
  await denied(getDoc(doc(other.db, 'users', owner.uid)));
  await denied(setDoc(doc(other.db, 'users', other.uid), { role: 'x' }));
});

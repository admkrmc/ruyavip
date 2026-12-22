/* global process */
// Çalıştırma: npm run test:rules (Java 11+ gerekir)
import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, createUserWithEmailAndPassword } from 'firebase/auth';
import {
  getFirestore, connectFirestoreEmulator, collection, doc, setDoc, getDoc, getDocs, updateDoc, deleteDoc,
  query, where, terminate, writeBatch, arrayUnion, arrayRemove, deleteField
} from 'firebase/firestore';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Yalnızca emülatörde çalışır: npm run test:rules');

const HOST = '127.0.0.1:8080';
const DAY = 86400000;
const inDays = (n) => new Date(Date.now() + n * DAY);
const run = Date.now();
const apps = [];
const client = async (name) => {
  const app = initializeApp({ apiKey: 'demo', projectId: 'demo-ruyavip' }, name);
  const db = getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  apps.push([app, db]);
  const email = `${name}-${run}@test.local`;
  let uid = null;
  if (name !== 'anon') {
    const auth = getAuth(app);
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    uid = (await createUserWithEmailAndPassword(auth, email, 'test1234')).user.uid;
  }
  return { db, uid, email };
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

const createInst = (c, id, { inst = {}, bill = {}, skipBill } = {}) => {
  const b = writeBatch(c.db);
  b.set(doc(c.db, 'institutions', id), {
    name: 'Test', classes: ['A', 'B'], memberIds: [c.uid],
    members: { [c.uid]: { role: 'owner', classes: [], name: 'K', email: c.email } }, ...inst
  });
  if (!skipBill) b.set(doc(c.db, 'billing', id), { plan: 'trial', seats: 50, activeIds: [], validUntil: inDays(14), ...bill });
  return b.commit();
};
const invite = (c, id, code, who, extra = {}) => setDoc(doc(c.db, `institutions/${id}/invites/${code}`), {
  role: 'teacher', classes: ['A'], email: who.email, name: 'N', institutionName: 'Test', expiresAt: inDays(7), ...extra
});
const join = (c, id, code, extra = {}, keepInvite) => {
  const b = writeBatch(c.db);
  b.update(doc(c.db, 'institutions', id), {
    [`members.${c.uid}`]: { role: 'teacher', classes: ['A'], name: 'N', email: c.email, invite: code, ...extra },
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
let owner, manager, teacher, other, anon, late;
before(async () => {
  [owner, manager, teacher, other, anon, late] = await Promise.all(['owner', 'manager', 'teacher', 'other', 'anon', 'late'].map(client));
  await createInst(owner, I);
  await invite(owner, I, 'm1', manager, { role: 'manager', classes: [] });
  await join(manager, I, 'm1', { role: 'manager', classes: [] });
  await invite(manager, I, 't1', teacher);
  await join(teacher, I, 't1');
  await student(owner, I, 'sA');
  await student(manager, I, 'sB', { className: 'B' });
});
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

test('kimse kendi yetkisini yükseltemez', async () => {
  const boss = { role: 'owner', classes: [], name: 'N', email: teacher.email };
  await denied(member(teacher, I, teacher.uid, boss));
  await denied(member(teacher, I, manager.uid, null));
  await denied(member(manager, I, manager.uid, boss));
  await denied(member(manager, I, owner.uid, null));
  await denied(member(manager, I, teacher.uid, { ...boss, role: 'manager' }));
  await denied(member(owner, I, owner.uid, null));
  await denied(member(owner, I, other.uid, { ...boss, role: 'teacher' })); // davetsiz ekleme
  await denied(updateDoc(doc(owner.db, 'institutions', I), { memberIds: arrayUnion(other.uid), lastChange: other.uid }));
  await denied(invite(manager, I, 'x1', other, { role: 'manager' }));
  await denied(invite(teacher, I, 'x2', other));
  await denied(invite(owner, I, 'x3', other, { role: 'owner' }));
  await member(manager, I, teacher.uid, { role: 'teacher', classes: ['A'], name: 'N2', email: teacher.email });
});

test('davet: yalnızca doğru e-posta, doğru yetki, tek kullanım, süresi içinde', async () => {
  await invite(owner, I, 'j1', late);
  await denied(join(other, I, 'j1'));
  await denied(join(other, I, 'j1', { email: late.email }));
  await denied(join(late, I, 'j1', { role: 'manager' }));
  await denied(join(late, I, 'j1', { classes: ['A', 'B'] }));
  await denied(join(late, I, 'j1', {}, true));
  await denied(deleteDoc(doc(late.db, `institutions/${I}/invites/j1`)));
  await serverSet(`institutions/${I}/invites/j1`, { expiresAt: { timestampValue: inDays(-1).toISOString() } });
  await denied(join(late, I, 'j1'));
  await invite(owner, I, 'j2', late);
  await join(late, I, 'j2');
  assert.equal((await getDoc(doc(owner.db, `institutions/${I}/invites/j2`))).exists(), false);
  await member(manager, I, late.uid, null); // çıkarılınca erişim biter
  await denied(getDoc(doc(late.db, 'institutions', I)));
  await denied(join(late, I, 'j2'));
});

test('kurum deneme paketiyle açılır, paket uydurulamaz', async () => {
  const id = `yeni${run}`;
  await denied(createInst(other, id, { skipBill: true }));
  await denied(createInst(other, id, { inst: { name: '' } }));
  await denied(createInst(other, id, { inst: { memberIds: [owner.uid] } }));
  for (const bill of [{ seats: 500 }, { plan: 'yearly' }, { validUntil: inDays(60) }, { activeIds: ['x'] }]) await denied(createInst(other, id, { bill }));
  await createInst(other, id);
  await denied(createInst(other, id));
  await denied(deleteDoc(doc(other.db, 'billing', id)));
  await denied(deleteDoc(doc(other.db, 'institutions', id)));
  for (const data of [{ seats: 500 }, { validUntil: inDays(365) }, { plan: 'yearly' }]) await denied(updateDoc(doc(other.db, 'billing', id), data));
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

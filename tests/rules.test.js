/* global process */
// Çalıştırma: npm run test:rules (Java 11+ gerekir)
import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, createUserWithEmailAndPassword } from 'firebase/auth';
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
const TEACH = { students: 'view', allergies: 'view', attendance: 'edit', dailyReports: 'edit', announcements: 'view', foodMenus: 'view' };
const ALL = { students: 'edit', allergies: 'view', attendance: 'edit', dailyReports: 'edit', parents: 'edit', payments: 'edit', announcements: 'edit', foodMenus: 'edit', cleaning: 'view', staff: 'edit', settings: 'edit' };
const MANAGER = { role: 'manager', classes: [], job: 'Müdür', allClasses: true, perms: ALL };
const TEACHER = { role: 'teacher', classes: ['A'], job: 'Öğretmen', allClasses: false, perms: TEACH };
const invite = (c, id, code, who, extra = {}) => setDoc(doc(c.db, `institutions/${id}/invites/${code}`), {
  ...TEACHER, email: who.email, name: 'N', institutionName: 'Test', expiresAt: inDays(7), ...extra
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
let owner, manager, teacher, other, anon, late;
before(async () => {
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

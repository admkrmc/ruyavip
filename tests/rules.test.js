/* global process */
// Çalıştırma: npm run test:rules (Java 11+ gerekir)
import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, createUserWithEmailAndPassword } from 'firebase/auth';
import {
  getFirestore, connectFirestoreEmulator, collection, doc, addDoc, setDoc, getDoc, getDocs, updateDoc, deleteDoc,
  query, where, terminate
} from 'firebase/firestore';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Yalnızca emülatörde çalışır: npm run test:rules');

const apps = [];
const client = async (name) => {
  const app = initializeApp({ apiKey: 'demo', projectId: 'demo-ruyavip' }, name);
  const db = getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  apps.push([app, db]);
  let uid = null;
  if (name !== 'anon') {
    const auth = getAuth(app);
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    uid = (await createUserWithEmailAndPassword(auth, `${name}-${Date.now()}@test.local`, 'test1234')).user.uid;
  }
  return { db, uid };
};
const denied = (promise) => assert.rejects(promise, { code: 'permission-denied' });
const institution = (uid) => ({ name: 'Test', classes: ['A'], adminIds: [uid] });

let a, b, anon, instA;
before(async () => {
  a = await client('a');
  b = await client('b');
  anon = await client('anon');
  instA = (await addDoc(collection(a.db, 'institutions'), institution(a.uid))).id;
  await setDoc(doc(a.db, `institutions/${instA}/students/s1`), { name: 'Öğrenci' });
});
after(async () => { for (const [app, db] of apps) { await terminate(db); await deleteApp(app); } });

test('yönetici kendi kurumunu ve kayıtlarını okur, yazar, siler', async () => {
  const mine = await getDocs(query(collection(a.db, 'institutions'), where('adminIds', 'array-contains', a.uid)));
  assert.equal(mine.size, 1);
  assert.equal((await getDocs(collection(a.db, `institutions/${instA}/students`))).size, 1);
  await setDoc(doc(a.db, `institutions/${instA}/students/s2`), { name: 'X' });
  await deleteDoc(doc(a.db, `institutions/${instA}/students/s2`));
  await updateDoc(doc(a.db, 'institutions', instA), { name: 'Yeni ad' });
});

for (const who of ['b', 'anon']) {
  test(`${who === 'b' ? 'başka kurumun yöneticisi' : 'giriş yapmamış kişi'} erişemez`, async () => {
    const { db } = who === 'b' ? b : anon;
    await denied(getDoc(doc(db, 'institutions', instA)));
    await denied(getDocs(collection(db, 'institutions')));
    await denied(getDoc(doc(db, `institutions/${instA}/students/s1`)));
    await denied(getDocs(collection(db, `institutions/${instA}/students`)));
    await denied(setDoc(doc(db, `institutions/${instA}/students/s3`), { name: 'X' }));
    await denied(deleteDoc(doc(db, `institutions/${instA}/students/s1`)));
    await denied(updateDoc(doc(db, 'institutions', instA), { name: 'Ele geçirildi' }));
  });
}

test('yönetici listesi uygulamadan değiştirilemez, kurum silinemez', async () => {
  await denied(updateDoc(doc(a.db, 'institutions', instA), { adminIds: [a.uid, b.uid] }));
  await denied(deleteDoc(doc(a.db, 'institutions', instA)));
});

test('başkası adına veya geçersiz kurum oluşturulamaz', async () => {
  await denied(addDoc(collection(b.db, 'institutions'), institution(a.uid)));
  await denied(addDoc(collection(b.db, 'institutions'), { ...institution(b.uid), name: '' }));
  await denied(addDoc(collection(anon.db, 'institutions'), institution('anon')));
});

test('profil yalnızca sahibine açık, eski üst düzey koleksiyonlar kapalı', async () => {
  await getDoc(doc(a.db, 'users', a.uid));
  await denied(getDoc(doc(a.db, 'users', b.uid)));
  await denied(setDoc(doc(a.db, 'users', a.uid), { role: 'x' }));
  await denied(getDocs(collection(a.db, 'students')));
});

/**
 * Firestore servis katmanı.
 * Tüm fonksiyonlar tam koleksiyon yolu alır (ör. "institutions/abc/students").
 * Bileşenler bunu doğrudan değil, yolu aktif kuruma göre kuran
 * hooks/useFirestore üzerinden kullanır.
 */
import {
  collection, doc, getDoc, getDocs, addDoc, setDoc, updateDoc, deleteDoc,
  query, where, orderBy, limit, onSnapshot, writeBatch, serverTimestamp, arrayUnion, arrayRemove, deleteField
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { assertWritable } from '../utils/viewOnly';

const BATCH_SIZE = 400; // Firestore sınırı 500

const toRecord = (snap) => {
  const data = snap.data();
  return {
    ...data,
    id: snap.id,
    createdAt: data.createdAt?.toDate?.() ?? null,
    updatedAt: data.updatedAt?.toDate?.() ?? null
  };
};

// id ve zaman damgaları belgenin içine kopyalanmasın
const clean = (data) => {
  const copy = { ...data };
  delete copy.id;
  delete copy.createdAt;
  delete copy.updatedAt;
  return copy;
};

/** options: { where: [[alan, op, değer], ...], orderBy: [alan, yön], limit } */
const buildQuery = (path, options = {}) => {
  const parts = (options.where || []).map(([field, op, value]) => where(field, op, value));
  if (options.orderBy) parts.push(orderBy(...options.orderBy));
  if (options.limit) parts.push(limit(options.limit));
  return query(collection(db, path), ...parts);
};

export const getAll = async (path, options) =>
  (await getDocs(buildQuery(path, options))).docs.map(toRecord);

export const getById = async (path, id) => {
  const snap = await getDoc(doc(db, path, id));
  return snap.exists() ? toRecord(snap) : null;
};

export const subscribe = (path, onData, onError, options) =>
  onSnapshot(buildQuery(path, options), (snap) => onData(snap.docs.map(toRecord)), onError);

/** subscribe gibi; ayrıca sunucunun henüz onaylamadığı kayıtların kimliklerini verir. */
export const subscribeWithPending = (path, onData, onError, options) =>
  onSnapshot(buildQuery(path, options), { includeMetadataChanges: true }, (snap) => onData(
    snap.docs.map(toRecord),
    snap.docs.filter((d) => d.metadata.hasPendingWrites).map((d) => d.id)
  ), onError);

/** Tek belgeyi canlı dinler; belge yoksa null verir. */
export const subscribeDoc = (path, id, onData, onError) =>
  onSnapshot(doc(db, path, id), (snap) => onData(snap.exists() ? toRecord(snap) : null), onError);

// Belge alanlarında kullanılan özel değerler
export const listAdd = arrayUnion;
export const listRemove = arrayRemove;
export const removeField = deleteField;
export const serverTime = serverTimestamp;

/** inViewOnly: destek görünümünde de yazılabilen tek şey, destek yazışması */
export const create = async (path, data, { inViewOnly = false } = {}) => {
  if (!inViewOnly) assertWritable();
  const ref = await addDoc(collection(db, path), {
    ...clean(data),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });
  return ref.id;
};

/** Belirli bir kimlikle yazar; belge varsa alanları birleştirir. */
export const set = async (path, id, data) => {
  assertWritable();
  await setDoc(doc(db, path, id), { ...clean(data), updatedAt: serverTimestamp() }, { merge: true });
};

export const update = async (path, id, data) => {
  assertWritable();
  await updateDoc(doc(db, path, id), { ...clean(data), updatedAt: serverTimestamp() });
};

export const remove = async (path, id) => {
  assertWritable();
  await deleteDoc(doc(db, path, id));
};

export const newId = (path) => doc(collection(db, path)).id;

/** ops: [{ type: 'set' | 'update' | 'delete', path, id, data }] */
export const commitBatch = async (ops) => {
  assertWritable();
  for (let i = 0; i < ops.length; i += BATCH_SIZE) {
    const batch = writeBatch(db);
    ops.slice(i, i + BATCH_SIZE).forEach(({ type, path, id, data }) => {
      const ref = doc(db, path, id);
      if (type === 'delete') batch.delete(ref);
      else if (type === 'update') batch.update(ref, { ...clean(data), updatedAt: serverTimestamp() });
      else batch.set(ref, { createdAt: serverTimestamp(), ...clean(data), updatedAt: serverTimestamp() }, { merge: true });
    });
    await batch.commit();
  }
};

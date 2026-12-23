import { useEffect, useMemo, useState } from 'react';
import * as service from '../services/firestore';
import { useAuth } from '../contexts/AuthContext';
import { errorMessage } from '../utils/errors';

const EMPTY = [];
// Çalışan bu koleksiyonlarda yalnızca kendi sınıflarını görebilir (firestore.rules ile aynı)
const PER_CLASS = ['students', 'careNotes', 'attendance', 'dailyReports'];
// Adı yetki bölümünden farklı olan koleksiyonlar
const MODULE_OF = { leaves: 'staff', careNotes: 'allergies' };

// Yetkisi kayda göre değişenler: neyi görebileceğini sorguyu yazan belirler (hooks/useCleaning)
const PER_RECORD = ['cleaningAreas', 'cleaningLogs', 'invites'];

const scoped = (options = {}, classes) => (classes
  ? { ...options, where: [...(options.where || []), ['className', 'in', classes.slice(0, 30)]] }
  : options);

/**
 * Aktif kurumun bir koleksiyonunu canlı dinler ve yazma fonksiyonlarını verir.
 * @param {string} name - Koleksiyon adı (ör. "students")
 * @param {Object} options - { where, orderBy, limit }; null ise hiç okunmaz
 */
export const useFirestore = (name, options = {}) => {
  const { currentInstitution, allClasses, myClasses, canView } = useAuth();
  const base = `institutions/${currentInstitution.id}`;
  const path = `${base}/${name}`;
  const scopeKey = JSON.stringify(!allClasses && PER_CLASS.includes(name) ? myClasses : null);
  const optionsKey = JSON.stringify(scoped(options, JSON.parse(scopeKey)));
  const noAccess = options === null || scopeKey === '[]'
    || (!PER_RECORD.includes(name) && !canView(MODULE_OF[name] || name)); // sınıfı veya yetkisi yok: boş liste
  const key = `${path}|${optionsKey}`;

  // Sonuç, ait olduğu sorguyla saklanır; kurum/tarih değişince eski veri görünmez.
  const [state, setState] = useState({ key: null, data: EMPTY, error: null });

  useEffect(() => (noAccess ? undefined : service.subscribe(
    path,
    (data) => setState({ key, data, error: null }),
    (err) => setState({ key, data: EMPTY, error: errorMessage(err) }),
    JSON.parse(optionsKey)
  )), [path, key, optionsKey, noAccess]);

  const actions = useMemo(() => ({
    add: (data) => service.create(path, data),
    set: (id, data) => service.set(path, id, data),
    update: (id, data) => service.update(path, id, data),
    remove: (id) => service.remove(path, id),
    getById: (id) => service.getById(path, id),
    getAll: (opts) => service.getAll(path, scoped(opts, JSON.parse(scopeKey))),
    newId: () => service.newId(path),
    /** ops içindeki "collection" aktif kuruma göre çözülür; "path" verilirse aynen kullanılır */
    batch: (ops) => service.commitBatch(ops.map((op) => ({ ...op, path: op.path || `${base}/${op.collection || name}` })))
  }), [path, base, name, scopeKey]);

  const ready = noAccess || state.key === key;
  return {
    data: ready && !noAccess ? state.data : EMPTY,
    loading: !ready,
    error: ready && !noAccess ? state.error : null,
    ...actions
  };
};

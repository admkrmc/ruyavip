import { useMemo } from 'react';
import * as service from '../services/firestore';
import { useAuth } from '../contexts/AuthContext';
import { useLive } from './useLive';

// Çalışan bu koleksiyonlarda yalnızca kendi sınıflarını görebilir (firestore.rules ile aynı)
const PER_CLASS = ['students', 'careNotes', 'childCards', 'attendance', 'dailyReports'];
// Adı yetki bölümünden farklı olan koleksiyonlar
const MODULE_OF = { leaves: 'staff', careNotes: 'allergies', childCards: 'students', guardianInvites: 'guardians' };

// Yetkisi kayda göre değişenler: neyi görebileceğini sorguyu yazan belirler (hooks/useCleaning, hooks/useMessages)
const PER_RECORD = ['cleaningAreas', 'cleaningLogs', 'invites', 'messages'];

// Firma destek görünümünde bunları okuyamaz (firestore.rules da reddeder)
const NOT_IN_SUPPORT = ['messages', 'invites', 'guardians', 'guardianInvites'];

const scoped = (options = {}, classes) => (classes
  ? { ...options, where: [...(options.where || []), ['className', 'in', classes.slice(0, 30)]] }
  : options);

/**
 * Aktif kurumun bir koleksiyonunu canlı dinler ve yazma fonksiyonlarını verir.
 * @param {string} name - Koleksiyon adı (ör. "students")
 * @param {Object} options - { where, orderBy, limit }; null ise hiç okunmaz
 */
export const useFirestore = (name, options = {}) => {
  const { currentInstitution, allClasses, myClasses, canView, support } = useAuth();
  const base = `institutions/${currentInstitution.id}`;
  const path = `${base}/${name}`;
  const scopeKey = JSON.stringify(!allClasses && PER_CLASS.includes(name) ? myClasses : null);
  const noAccess = options === null || (support && NOT_IN_SUPPORT.includes(name)) || scopeKey === '[]'
    || (!PER_RECORD.includes(name) && !canView(MODULE_OF[name] || name)); // sınıfı veya yetkisi yok: boş liste
  const live = useLive(noAccess ? null : path, noAccess ? {} : scoped(options, JSON.parse(scopeKey)));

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

  return { ...live, ...actions };
};

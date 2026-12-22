import { useEffect, useMemo, useState } from 'react';
import * as service from '../services/firestore';
import { useAuth } from '../contexts/AuthContext';
import { errorMessage } from '../utils/errors';

const EMPTY = [];

/**
 * Aktif kurumun bir koleksiyonunu canlı dinler ve yazma fonksiyonlarını verir.
 * @param {string} name - Koleksiyon adı (ör. "students")
 * @param {Object} options - { where, orderBy, limit }
 */
export const useFirestore = (name, options = {}) => {
  const { currentInstitution } = useAuth();
  const base = `institutions/${currentInstitution.id}`;
  const path = `${base}/${name}`;
  const optionsKey = JSON.stringify(options);
  const key = `${path}|${optionsKey}`;

  // Sonuç, ait olduğu sorguyla saklanır; kurum/tarih değişince eski veri görünmez.
  const [state, setState] = useState({ key: null, data: EMPTY, error: null });

  useEffect(() => service.subscribe(
    path,
    (data) => setState({ key, data, error: null }),
    (err) => setState({ key, data: EMPTY, error: errorMessage(err) }),
    JSON.parse(optionsKey)
  ), [path, key, optionsKey]);

  const actions = useMemo(() => ({
    add: (data) => service.create(path, data),
    set: (id, data) => service.set(path, id, data),
    update: (id, data) => service.update(path, id, data),
    remove: (id) => service.remove(path, id),
    getById: (id) => service.getById(path, id),
    getAll: (opts) => service.getAll(path, opts),
    newId: () => service.newId(path),
    /** ops içindeki "collection" aktif kuruma göre çözülür */
    batch: (ops) => service.commitBatch(ops.map((op) => ({ ...op, path: `${base}/${op.collection || name}` })))
  }), [path, base, name]);

  const ready = state.key === key;
  return {
    data: ready ? state.data : EMPTY,
    loading: !ready,
    error: ready ? state.error : null,
    ...actions
  };
};

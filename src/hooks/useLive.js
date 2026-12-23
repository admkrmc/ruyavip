import { useEffect, useState } from 'react';
import * as service from '../services/firestore';
import { errorMessage } from '../utils/errors';

const EMPTY = [];

/** Bir koleksiyonu canlı dinler. path null ise okunmaz. Sonuç ait olduğu sorguyla saklanır; sorgu değişince eski veri görünmez. */
export const useLive = (path, options = {}) => {
  const optionsKey = JSON.stringify(options);
  const key = path && `${path}|${optionsKey}`;
  const [state, setState] = useState({ key: null, data: EMPTY, error: null });

  useEffect(() => (path ? service.subscribe(
    path,
    (data) => setState({ key, data, error: null }),
    (err) => setState({ key, data: EMPTY, error: errorMessage(err) }),
    JSON.parse(optionsKey)
  ) : undefined), [path, key, optionsKey]);

  const ready = !path || state.key === key;
  return { data: ready && path ? state.data : EMPTY, loading: !ready, error: ready && path ? state.error : null };
};

/** Tek belge: data null ise belge yoktur. */
export const useLiveDoc = (path, id) => {
  const key = path && `${path}/${id}`;
  const [state, setState] = useState({ key: null, data: null, error: null });

  useEffect(() => (path ? service.subscribeDoc(
    path, id,
    (data) => setState({ key, data, error: null }),
    (err) => setState({ key, data: null, error: errorMessage(err) })
  ) : undefined), [path, id, key]);

  const ready = !path || state.key === key;
  return { data: ready && path ? state.data : null, loading: !ready, error: ready && path ? state.error : null };
};

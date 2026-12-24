import { useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useFirestore } from './useFirestore';
import { usePortal } from './usePortal';

const careNote = (s) => s.allergies?.trim() && { name: s.name, className: s.className, allergies: s.allergies.trim() };
const childCard = (s) => ({ studentId: s.id, name: s.name, className: s.className });

/** Aktif öğrencilerin bir koleksiyondaki kopyalarını eşitler. */
const useMirror = (collection, build, students, allowed) => {
  const { data: copies, loading, error, batch } = useFirestore(collection);
  const enabled = allowed && !loading && !error;

  useEffect(() => {
    if (!enabled) return;
    const wanted = new Map(students.filter((s) => s.status === 'active').map((s) => [s.id, build(s)]).filter(([, data]) => data));
    const current = new Map(copies.map((c) => [c.id, c]));
    const ops = [
      ...[...wanted].filter(([id, w]) => Object.keys(w).some((k) => current.get(id)?.[k] !== w[k])).map(([id, data]) => ({ type: 'set', id, data })),
      ...copies.filter((c) => !wanted.has(c.id)).map((c) => ({ type: 'delete', id: c.id }))
    ];
    if (ops.length) batch(ops).catch((err) => console.error(`${collection} eşitlenemedi`, err));
  }, [enabled, collection, build, students, copies, batch]);
};

/**
 * Alerji listesini (careNotes) ve veli kartlarını (childCards) öğrenci kartlarıyla, veli ekranındaki okul adını
 * kurum adıyla eşitler. Kart kaydedilirken kopyalar da yazılır; bu, kopya özelliğinden önce girilmiş öğrenciler
 * içindir. Yalnızca tüm öğrencileri düzenleyebilen kişide çalışır.
 */
export const useCardSync = (students, studentsLoading) => {
  const { canEdit, allClasses, billing, isOwner, currentInstitution, support } = useAuth();
  const allowed = !support && canEdit('students') && allClasses && !billing.closed && !studentsLoading;
  useMirror('careNotes', careNote, students, allowed);
  useMirror('childCards', childCard, students, allowed);

  const { saved, savedName, savePortal } = usePortal();
  const renamed = !support && isOwner && saved && savedName !== currentInstitution.name;
  useEffect(() => {
    if (renamed) savePortal().catch((err) => console.error('Veli ekranı adı eşitlenemedi', err));
    // savePortal her çizimde yenilenir; yalnızca ad değişince çalışmalı
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [renamed]);
};

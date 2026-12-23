import { useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useFirestore } from './useFirestore';

/**
 * Alerji listesini (careNotes) öğrenci kartlarıyla eşitler. Kart kaydedilirken kopya da yazılır;
 * bu, kopya özelliğinden önce girilmiş öğrenciler içindir. Yalnızca tüm öğrencileri düzenleyebilen kişide çalışır.
 */
export const useAllergySync = (students, studentsLoading) => {
  const { canEdit, allClasses, billing } = useAuth();
  const { data: notes, loading, error, batch } = useFirestore('careNotes');
  const enabled = canEdit('students') && allClasses && !billing.closed && !studentsLoading && !loading && !error;

  useEffect(() => {
    if (!enabled) return;
    const wanted = new Map(students.filter((s) => s.status === 'active' && s.allergies?.trim())
      .map((s) => [s.id, { name: s.name, className: s.className, allergies: s.allergies.trim() }]));
    const current = new Map(notes.map((n) => [n.id, n]));
    const ops = [
      ...[...wanted].filter(([id, w]) => Object.keys(w).some((k) => current.get(id)?.[k] !== w[k]))
        .map(([id, data]) => ({ type: 'set', id, data })),
      ...notes.filter((n) => !wanted.has(n.id)).map((n) => ({ type: 'delete', id: n.id }))
    ];
    if (ops.length) batch(ops).catch((err) => console.error('Alerji listesi eşitlenemedi', err));
  }, [enabled, students, notes, batch]);
};

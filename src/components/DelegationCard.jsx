import React, { useState } from 'react';
import { Link2 } from 'lucide-react';
import { Card } from './ui/Card';
import { Button } from './ui/Button';
import { Select } from './ui/Input';
import { FormModal } from './ui/FormModal';
import { useAuth } from '../contexts/AuthContext';
import { CLEANER_JOB, DELEGABLE_JOBS, LEADERS, delegation, managedJobs } from '../utils/permissions';
import { byName } from '../utils/helpers';

const OWNER = 'kurucu';
const SEVERAL = '*'; // görev birden fazla kişiye bağlı; dokunulmazsa öyle kalır

/** Hangi görev kime bağlı: o görevdekilerin yetkisini kim ayarlar? Yalnızca kurucu görür. */
const DelegationCard = ({ members, onSaved }) => {
  const { changeMember } = useAuth();
  const [form, setForm] = useState(null); // { görev: uid | OWNER | SEVERAL }

  // Yetkisi onaylanmamış kişiye devredilmez
  const people = members.filter((m) => m.role !== 'owner' && m.perms)
    .sort((a, b) => LEADERS.includes(b.job) - LEADERS.includes(a.job) || byName(a, b));
  const leadersOf = (job) => people.filter((m) => managedJobs(m).includes(job));
  const current = (job) => { const list = leadersOf(job); return list.length > 1 ? SEVERAL : list[0]?.uid || OWNER; };
  const assigned = DELEGABLE_JOBS.filter((job) => leadersOf(job).length);

  const save = async () => {
    const changed = DELEGABLE_JOBS.filter((job) => form[job] !== current(job));
    for (const person of people) {
      const before = managedJobs(person);
      const after = DELEGABLE_JOBS.filter((job) => (changed.includes(job) ? form[job] === person.uid : before.includes(job)));
      if (after.join() === before.join()) continue;
      const gainsCleaners = after.includes(CLEANER_JOB) && !before.includes(CLEANER_JOB);
      await changeMember(person.uid, {
        manages: delegation(after),
        // Temizlik personelini yöneten, temizlik alanlarını da atayabilsin
        ...(gainsCleaners && { perms: { ...person.perms, cleaning: 'edit' } })
      });
    }
    if (changed.length) onSaved();
  };

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold text-gray-800">Kim kime bağlı?</h3>
          <p className="text-sm text-gray-500">Seçtiğiniz kişi, o görevdekilerin yetkilerini sizin yerinize ayarlar.</p>
        </div>
        <Button variant="outline" icon={Link2} disabled={!people.length} onClick={() => setForm(Object.fromEntries(DELEGABLE_JOBS.map((job) => [job, current(job)])))}>Düzenle</Button>
      </div>
      <ul className="mt-3 text-sm text-gray-700 space-y-1">
        {assigned.map((job) => <li key={job}><strong>{job}:</strong> {leadersOf(job).map((m) => m.name).join(', ')}</li>)}
        <li className="text-gray-500">{assigned.length ? 'Diğer görevler size bağlı.' : 'Bütün görevler size bağlı.'}</li>
      </ul>

      <FormModal isOpen={!!form} onClose={() => setForm(null)} onSubmit={save} title="Kim Kime Bağlı?" submitText="Onayla ve Kaydet">
        {form && (
          <>
            <p className="p-3 bg-blue-50 text-blue-800 rounded-lg text-sm">
              Seçtiğiniz kişi o görevdekileri davet edebilir, otomatik yetkilerini kısıp açabilir ve ekipten çıkarabilir.
              Otomatik yetkilerden fazlasını veremez ve kendi yetkisini değiştiremez. Siz her zaman her şeyi değiştirebilirsiniz.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {DELEGABLE_JOBS.map((job) => (
                <Select key={job} label={job} value={form[job]} onChange={(e) => setForm({ ...form, [job]: e.target.value })}
                  options={[
                    { value: OWNER, label: 'Kurucu (siz)' },
                    ...(current(job) === SEVERAL ? [{ value: SEVERAL, label: leadersOf(job).map((m) => m.name).join(', ') }] : []),
                    ...people.map((m) => ({ value: m.uid, label: `${m.name} (${m.job})` }))
                  ]} />
              ))}
            </div>
          </>
        )}
      </FormModal>
    </Card>
  );
};

export default DelegationCard;

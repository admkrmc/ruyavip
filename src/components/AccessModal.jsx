import React, { useState } from 'react';
import { AlertTriangle, CheckCircle, RotateCcw, XCircle } from 'lucide-react';
import { Button } from './ui/Button';
import { Input, Select } from './ui/Input';
import { FormModal } from './ui/FormModal';
import { CheckboxGroup } from './ui/Page';
import { useAuth } from '../contexts/AuthContext';
import { useFirestore } from '../hooks/useFirestore';
import { useForm } from '../hooks/useForm';
import { validators } from '../utils/validation';
import { addDays } from '../utils/dateHelpers';
import { toE164, toOptions } from '../utils/helpers';
import {
  CLEANER_JOB, DELEGABLE_JOBS, LEVELS, MODULES, checkAccess, delegation, grantable, jobRole, limitedAccess, managedJobs as managedJobsOf, memberAccess, setLevel, summarize
} from '../utils/permissions';

const INVITE_DAYS = 7;
const SCHEMA = {
  name: [validators.required('Ad soyad zorunludur')],
  email: [validators.required('E-posta zorunludur'), validators.email()],
  phone: [validators.required('Şifre oluşturma kodu bu telefona gider'), validators.phone()]
};
const ACTIVE = { none: 'bg-gray-500 text-white', view: 'bg-blue-600 text-white', edit: 'bg-primary-700 text-white' };

const initialForm = ({ uid, name = '', email = '', phone = '', job = '', classes = [], ...member }, limit) => {
  const base = { name, email, phone, job, classes, managing: managedJobsOf({ ...member, role: 'teacher' }) };
  if (uid) return { ...base, job: job || (member.role === 'manager' ? 'Müdür' : ''), ...memberAccess({ ...member, classes }) };
  return { ...base, ...limitedAccess(job, limit) };
};

/**
 * Görev ve yetki penceresi; kurucu veya kurucunun yetki devrettiği kişi açar.
 * Devredilen kişi görevin otomatik yetkilerinin üstüne çıkamaz (firestore.rules da denetler).
 * person: { uid, ... } ekipteki üyeyi düzenler; uid yoksa davet oluşturur.
 */
const AccessModal = ({ person, onClose, onSaved, intro }) => {
  const { currentInstitution, changeMember, isOwner, managedJobs, grantLimit, allClasses: fullScope, myClasses } = useAuth();
  const { set, newId } = useFirestore('invites', null); // yalnızca yazmak için
  const { form, field, setField, toggle, reset, validate } = useForm(initialForm(person, grantLimit(person.job)), person.uid ? {} : SCHEMA);
  const [notes, setNotes] = useState([]);
  const [approved, setApproved] = useState(''); // onaylanan seçim; seçim değişince onay düşer
  const [tried, setTried] = useState(false);

  // Kurumdan silinmiş sınıflar listede görünmez, kayda da girmez
  const classes = form.classes.filter((c) => currentInstitution.classes.includes(c));
  const { job, allClasses, perms } = form;
  const manages = isOwner ? delegation(form.managing) : {};
  const access = { job, allClasses, classes: allClasses ? [] : classes, perms, ...(isOwner && { manages }) };
  const limit = grantLimit(job);
  const saved = person.uid ? currentInstitution.members[person.uid] : null;
  const savedPerms = saved ? memberAccess(saved).perms : {};
  const classOptions = fullScope ? currentInstitution.classes : currentInstitution.classes.filter((c) => myClasses.includes(c) || saved?.classes.includes(c));
  const key = JSON.stringify(access);
  const { errors, warnings } = checkAccess(access);
  const preset = limitedAccess(job, limit);
  const customized = !!job && (allClasses !== preset.allClasses || MODULES.some(({ id }) => perms[id] !== preset.perms[id]));
  const summary = summarize(perms);

  const chooseJob = (value) => { reset({ ...form, job: value, ...limitedAccess(value, grantLimit(value)) }); setNotes([]); };
  const change = (id, level) => {
    const next = setLevel(perms, id, level);
    setField('perms', next.perms);
    setNotes(next.notes);
  };

  const toggleManaged = (target) => {
    toggle('managing', target);
    if (target === CLEANER_JOB && !form.managing.includes(target) && perms.cleaning !== 'edit') {
      setField('perms', { ...perms, cleaning: 'edit' });
      setNotes(['“Temizlik Takibi” de “Değiştirir” yapıldı, böylece temizlik alanlarını kişilere atayabilir.']);
    }
  };

  const save = async () => {
    setTried(true);
    if (!validate() || errors.length || approved !== key) return false;
    const data = { ...access, role: jobRole(job) };
    if (person.uid) {
      await changeMember(person.uid, data);
    } else {
      const email = form.email.trim().toLowerCase();
      if (Object.values(currentInstitution.members).some((m) => m.email === email)) {
        throw Object.assign(new Error('member'), { userMessage: 'Bu e-posta zaten ekibinizde. Yetkisini listeden düzenleyin.' });
      }
      if (isOwner && !form.managing.length) delete data.manages;
      await set(newId(), { ...data, name: form.name.trim(), email, phone: toE164(form.phone), institutionName: currentInstitution.name, expiresAt: addDays(new Date(), INVITE_DAYS) });
    }
    onSaved?.(data);
  };

  return (
    <FormModal isOpen onClose={onClose} onSubmit={save} title={person.uid ? `${person.name} – Yetkiler` : 'Giriş Yetkisi Ver'}
      submitText={person.uid ? 'Yetkileri Kaydet' : 'Davet Oluştur'}>
      {intro && <p className="p-3 bg-blue-50 text-blue-800 rounded-lg text-sm">{intro}</p>}
      {!person.uid && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input label="Ad Soyad" maxLength={100} {...field('name')} required />
          <Input label="E-posta" type="email" placeholder="Bu adresle giriş yapacak" {...field('email')} required />
          <Input label="Cep telefonu" type="tel" placeholder="0532 111 2233" {...field('phone')} required />
        </div>
      )}
      <Select label="Görev" options={toOptions(managedJobs)} value={job} onChange={(e) => chooseJob(e.target.value)}
        error={tried && !job ? 'Görev seçin' : undefined} required />

      {job && (
        <>
          <fieldset>
            <legend className="block text-sm font-medium text-gray-700 mb-2">Hangi çocukları görsün?</legend>
            <div className="flex flex-wrap gap-4 mb-2">
              {[[false, 'Yalnızca seçilen sınıflar'], [true, 'Tüm sınıflar']].map(([value, label]) => (
                <label key={label} className="flex items-center gap-2 text-sm cursor-pointer">
                  <input type="radio" name="allClasses" checked={allClasses === value} onChange={() => setField('allClasses', value)}
                    disabled={(jobRole(job) === 'manager' && !value) || (value && !!limit && !limit.allClasses && !saved?.allClasses)} className="w-4 h-4 accent-primary-600" /> {label}
                </label>
              ))}
            </div>
            {!allClasses && (
              <CheckboxGroup label="Sınıflar" options={toOptions(classOptions)} selected={classes} onToggle={(c) => toggle('classes', c)}
                emptyText="Henüz sınıf yok. Önce Kurum Ayarları bölümünden sınıf ekleyin." />
            )}
          </fieldset>

          <section aria-label="Bölüm yetkileri">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <p className="text-sm font-medium text-gray-700">
                Bölüm yetkileri <span className="font-normal text-gray-500">{customized ? '(siz değiştirdiniz)' : `(${job} için otomatik)`}</span>
              </p>
              {customized && <Button size="sm" variant="outline" icon={RotateCcw} onClick={() => chooseJob(job)}>Otomatik Ayara Dön</Button>}
            </div>
            {limit && <p className="mb-2 text-xs text-gray-500">Bu görevin otomatik yetkilerini kısabilir veya geri açabilirsiniz. Daha fazlasını yalnızca kurucu verebilir.</p>}
            <ul className="border border-gray-200 rounded-lg divide-y divide-gray-100">
              {MODULES.map(({ id, label, hint, levels }) => (
                <li key={id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                  <div className="min-w-[180px] flex-1">
                    <p className="text-sm font-medium text-gray-800">{label}{perms[id] !== preset.perms[id] && <span className="ml-2 text-xs text-orange-700">değiştirildi</span>}</p>
                    <p className="text-xs text-gray-500">{hint}</p>
                  </div>
                  <div role="group" aria-label={`${label} yetkisi`} className="flex rounded-lg border border-gray-300 overflow-hidden text-sm">
                    {levels.map((level) => (
                      <button key={level} type="button" aria-pressed={perms[id] === level} onClick={() => change(id, level)} disabled={!grantable(limit, id, level, savedPerms[id])}
                        className={`disabled:opacity-40 disabled:cursor-not-allowed px-3 py-1.5 font-medium ${perms[id] === level ? ACTIVE[level] : 'bg-white text-gray-600 hover:bg-gray-100'}`}>
                        {LEVELS[level]}
                      </button>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {isOwner && (
            <details open={form.managing.length > 0 || undefined} className="border border-gray-200 rounded-lg p-3">
              <summary className="text-sm font-medium text-gray-700 cursor-pointer">
                Başkalarının yetkisini de ayarlasın mı? <span className="font-normal text-gray-500">(isteğe bağlı{form.managing.length ? `, ${form.managing.length} görev seçili` : ''})</span>
              </summary>
              <p className="my-2 text-xs text-gray-500">Seçtiğiniz görevdeki kişileri davet edebilir, yetkilerini ayarlayabilir ve ekipten çıkarabilir. Otomatik yetkilerden fazlasını veremez, kendi yetkisini değiştiremez.</p>
              <CheckboxGroup label="Yönetebileceği görevler" options={toOptions(DELEGABLE_JOBS)} selected={form.managing} onToggle={toggleManaged} />
            </details>
          )}

          <div aria-live="polite" className="space-y-3 text-sm">
            {notes.length > 0 && <ul className="p-3 bg-blue-50 text-blue-800 rounded-lg space-y-1">{notes.map((n) => <li key={n}>{n}</li>)}</ul>}
            {errors.length > 0 && (
              <ul className="p-3 bg-red-50 text-red-700 rounded-lg space-y-1">
                {errors.map((e) => <li key={e} className="flex gap-2"><XCircle size={18} className="shrink-0" /> {e}</li>)}
              </ul>
            )}
            {warnings.length > 0 && (
              <div className="p-3 bg-yellow-50 text-yellow-900 rounded-lg">
                <p className="flex items-center gap-2 font-semibold mb-1"><AlertTriangle size={18} className="shrink-0" /> Lütfen kontrol edin</p>
                <ul className="space-y-1 list-disc pl-6">{warnings.map((w) => <li key={w}>{w}</li>)}</ul>
              </div>
            )}
          </div>

          <div className="p-4 bg-primary-50 rounded-lg text-sm space-y-1 text-gray-700">
            <p className="font-semibold text-gray-800">{form.name || 'Bu kişi'} şunları yapabilecek:</p>
            <p><strong>Değiştirir:</strong> {summary.edit.join(', ') || '-'}</p>
            <p><strong>Yalnızca görür:</strong> {summary.view.join(', ') || '-'}</p>
            {isOwner && form.managing.length > 0 && <p><strong>Yetkisini ayarlayabileceği görevler:</strong> {form.managing.join(', ')}</p>}
            <p><strong>Göremez:</strong> {summary.none.join(', ') || '-'}</p>
            {!errors.length && (
              <label className="flex items-start gap-2 pt-3 font-medium text-gray-800 cursor-pointer">
                <input type="checkbox" checked={approved === key} onChange={(e) => setApproved(e.target.checked ? key : '')} className="mt-0.5 w-4 h-4 accent-primary-600" />
                {warnings.length ? 'Uyarıları okudum, bu yetkileri bilerek veriyorum.' : 'Yetkileri kontrol ettim, onaylıyorum.'}
              </label>
            )}
            {tried && !errors.length && approved !== key && (
              <p role="alert" className="flex items-center gap-2 text-red-700"><CheckCircle size={16} /> Kaydetmek için yukarıdaki onay kutusunu işaretleyin.</p>
            )}
          </div>
        </>
      )}
    </FormModal>
  );
};

export default AccessModal;

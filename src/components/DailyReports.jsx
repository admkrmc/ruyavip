import React, { useState } from 'react';
import { Search, Plus, Edit2, Trash2, Send, FileText, Clock, Smile, AlertTriangle } from 'lucide-react';
import { Card } from './ui/Card';
import { Button } from './ui/Button';
import { Input, Select, TextArea } from './ui/Input';
import { FormModal } from './ui/FormModal';
import { Avatar, Badge, DataState, IconButton, PageHeader, StatTiles } from './ui/Page';
import { useAuth } from '../contexts/AuthContext';
import { useFirestore } from '../hooks/useFirestore';
import { useForm } from '../hooks/useForm';
import { useDialog } from '../hooks/useDialog';
import { validators } from '../utils/validation';
import { formatDate } from '../utils/dateHelpers';
import { byName, matches, openWhatsApp, today, toOptions } from '../utils/helpers';

const MOODS = {
  happy: ['😊', 'Mutlu'], energetic: ['😄', 'Enerjik'], calm: ['😌', 'Sakin'],
  tired: ['😴', 'Yorgun'], sad: ['😢', 'Üzgün'], cranky: ['😠', 'Huysuz']
};
const MEALS = { breakfast: 'Kahvaltı', lunch: 'Öğle yemeği', snack: 'Ara öğün' };
const AMOUNTS = toOptions(['Hepsi', 'Çoğu', 'Yarısı', 'Azı', 'Hiç']);
const QUALITIES = toOptions(['Çok İyi', 'İyi', 'Normal', 'Huzursuz']);
const HEALTH = toOptions(['Sağlıklı', 'Hafif Hasta', 'İlaç Verildi', 'Özel Durum']);

// Düz alanlar: her biri formda tek bir girişe karşılık gelir. Boş öğün "belirtilmedi" demektir.
const emptyReport = () => ({
  studentId: '', date: today(), mood: 'happy', activities: '',
  breakfast: '', breakfastNote: '', lunch: '', lunchNote: '', snack: '', snackNote: '',
  slept: false, sleepStart: '', sleepEnd: '', sleepQuality: '',
  bathroomCount: '', bathroomNote: '', health: 'Sağlıklı', healthNote: ''
});
const SCHEMA = {
  studentId: [validators.required('Öğrenci seçin')],
  date: [validators.required('Tarih zorunludur')],
  activities: [validators.required('Günlük notu yazın')]
};

const note = (text) => (text ? ` (${text})` : '');
const summary = (r) => [
  ...Object.entries(MEALS).filter(([key]) => r[key]).map(([key, label]) => `${label}: ${r[key]}${note(r[`${key}Note`])}`),
  r.slept
    ? `Uyku: ${[r.sleepStart, r.sleepEnd].filter(Boolean).join('–') || 'Uyudu'}${note(r.sleepQuality)}`
    : 'Uyku: Uyumadı',
  ...(r.bathroomCount !== '' ? [`Tuvalet: ${r.bathroomCount} kez${note(r.bathroomNote)}`] : []),
  `Sağlık: ${r.health}${note(r.healthNote)}`
];

const DailyReports = () => {
  const { currentInstitution, myClasses, canEdit } = useAuth();
  const editable = canEdit('dailyReports');
  const [date, setDate] = useState(today);
  const { data: reports, loading, error, set, update, remove, getById } = useFirestore('dailyReports', { where: [['date', '==', date]] });
  const { data: students } = useFirestore('students');
  const { form, field, setField, reset, validate } = useForm(emptyReport(), SCHEMA);
  const { confirm, dialog } = useDialog();
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [editing, setEditing] = useState(null);

  const active = students.filter((s) => s.status === 'active').sort(byName);
  const filtered = reports
    .filter((r) => matches(search, r.studentName) && (!classFilter || r.className === classFilter))
    .sort((a, b) => a.studentName.localeCompare(b.studentName, 'tr'));
  const sent = reports.filter((r) => r.sentToParent).length;
  const missing = active.filter((s) => !reports.some((r) => r.studentId === s.id));
  const selectedStudent = students.find((s) => s.id === form.studentId);

  const open = (report) => { reset({ ...emptyReport(), date, ...report }); setEditing(report || {}); };

  const save = async () => {
    if (!validate()) return false;
    if (editing.id) return update(editing.id, form);
    const id = `${form.date}_${form.studentId}`;
    if (await getById(id)) {
      throw Object.assign(new Error('duplicate'), { userMessage: 'Bu öğrencinin seçilen tarihte raporu var. Listeden düzenleyebilirsiniz.' });
    }
    await set(id, { ...form, studentName: selectedStudent.name, className: selectedStudent.className, sentToParent: false });
    setDate(form.date);
  };

  const send = (r) => {
    const student = students.find((s) => s.id === r.studentId);
    const text = [
      `*${r.studentName} – ${formatDate(r.date, 'long')}*`, `Ruh hali: ${MOODS[r.mood].join(' ')}`, ...summary(r), '', r.activities, '', currentInstitution.name
    ].join('\n');
    openWhatsApp(student?.phone, text);
    // WhatsApp'ta gönderilip gönderilmediğini bilemeyiz; kullanıcıya sorulur.
    if (!r.sentToParent) {
      confirm({
        type: 'info', title: 'Rapor gönderildi mi?', confirmText: 'Evet, Gönderdim', cancelText: 'Henüz Değil',
        message: 'Mesaj WhatsApp\'ta hazır açıldı. Gönderdiyseniz raporu "gönderildi" olarak işaretleyin.',
        action: () => update(r.id, { sentToParent: true })
      });
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader title="Günlük Raporlar" description={formatDate(date, 'full')}>
        {editable && <Button icon={Plus} onClick={() => open()} disabled={!active.length}>Yeni Rapor</Button>}
      </PageHeader>

      <StatTiles items={[
        { label: 'Rapor', value: reports.length, tone: 'blue', icon: FileText },
        { label: 'Gönderilen', value: sent, tone: 'green', icon: Send },
        { label: 'Gönderilmeyen', value: reports.length - sent, tone: 'orange', icon: Clock },
        { label: 'Raporu Olmayan', value: missing.length, tone: 'purple', icon: Smile }
      ]} />

      <Card>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Input aria-label="Rapor tarihi" type="date" max={today()} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
          <Select placeholder="Tüm sınıflar" value={classFilter} onChange={(e) => setClassFilter(e.target.value)} options={toOptions(myClasses)} />
          <Input aria-label="Ara" placeholder="Öğrenci ara..." value={search} onChange={(e) => setSearch(e.target.value)} icon={Search} />
        </div>
      </Card>

      <DataState loading={loading} error={error} empty={!filtered.length} emptyText={reports.length ? 'Filtrelere uyan rapor yok.' : 'Bu tarihte rapor yok.'}>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {filtered.map((r) => (
            <Card key={r.id} className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <Avatar name={r.studentName} />
                  <div>
                    <h3 className="font-semibold text-gray-800">{r.studentName}</h3>
                    <p className="text-sm text-gray-500">{r.className}</p>
                  </div>
                </div>
                <Badge tone={r.sentToParent ? 'green' : 'orange'}>{r.sentToParent ? 'Gönderildi' : 'Gönderilmedi'}</Badge>
              </div>
              <p className="text-gray-700 whitespace-pre-line">{r.activities}</p>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-sm text-gray-600">
                <li>Ruh hali: {MOODS[r.mood].join(' ')}</li>
                {summary(r).map((line) => <li key={line}>{line}</li>)}
              </ul>
              {editable && <div className="flex items-center gap-2 pt-3 border-t border-gray-100">
                <Button size="sm" variant="outline" icon={Send} onClick={() => send(r)}>WhatsApp ile Gönder</Button>
                <span className="flex-1" />
                <IconButton icon={Edit2} label="Düzenle" onClick={() => open(r)} className="text-primary-600 hover:bg-primary-50" />
                <IconButton icon={Trash2} label="Sil" className="text-red-600 hover:bg-red-50" onClick={() => confirm({
                  title: 'Raporu Sil', message: `${r.studentName} – ${formatDate(r.date)} raporu kalıcı olarak silinecek.`, action: () => remove(r.id)
                })} />
              </div>}
            </Card>
          ))}
        </div>
      </DataState>

      <FormModal isOpen={!!editing} onClose={() => setEditing(null)} onSubmit={save} title={editing?.id ? `${editing.studentName} – Raporu Düzenle` : 'Yeni Rapor'}>
        {!editing?.id && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select label="Öğrenci" options={active.map((s) => ({ value: s.id, label: `${s.name} (${s.className})` }))} {...field('studentId')} required />
            <Input label="Tarih" type="date" max={today()} {...field('date')} required />
          </div>
        )}
        {selectedStudent?.allergies && (
          <p className="flex items-center gap-2 p-3 bg-red-50 text-red-700 rounded-lg text-sm"><AlertTriangle size={16} className="shrink-0" /> Alerji / özel durum: {selectedStudent.allergies}</p>
        )}
        <fieldset>
          <legend className="block text-sm font-medium text-gray-700 mb-2">Ruh hali</legend>
          <div className="grid grid-cols-3 md:grid-cols-6 gap-2">
            {Object.entries(MOODS).map(([key, [emoji, label]]) => (
              <button key={key} type="button" aria-pressed={form.mood === key} onClick={() => setField('mood', key)}
                className={`p-2 rounded-lg border-2 ${form.mood === key ? 'border-primary-500 bg-primary-50' : 'border-gray-200 hover:border-gray-300'}`}>
                <span className="block text-2xl">{emoji}</span><span className="text-xs">{label}</span>
              </button>
            ))}
          </div>
        </fieldset>
        {Object.entries(MEALS).map(([key, label]) => (
          <div key={key} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select label={label} placeholder="Belirtilmedi" options={AMOUNTS} {...field(key)} />
            <Input label={`${label} notu`} {...field(`${key}Note`)} />
          </div>
        ))}
        <label className="flex items-center gap-2 font-medium text-gray-700">
          <input type="checkbox" checked={form.slept} onChange={(e) => setField('slept', e.target.checked)} className="w-4 h-4 accent-primary-600" /> Uyudu
        </label>
        {form.slept && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input label="Uyku başlangıcı" type="time" {...field('sleepStart')} />
            <Input label="Uyku bitişi" type="time" {...field('sleepEnd')} />
            <Select label="Uyku kalitesi" options={QUALITIES} {...field('sleepQuality')} />
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input label="Tuvalet (kez)" type="number" min="0" {...field('bathroomCount')} />
          <Input label="Tuvalet notu" {...field('bathroomNote')} />
          <Select label="Sağlık durumu" options={HEALTH} {...field('health')} />
          <Input label="Sağlık notu" {...field('healthNote')} />
        </div>
        <TextArea label="Günlük aktiviteler ve notlar" {...field('activities')} required />
      </FormModal>
      {dialog}
    </div>
  );
};

export default DailyReports;

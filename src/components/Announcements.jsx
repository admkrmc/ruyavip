import React, { useState } from 'react';
import { Search, Plus, Bell, FileEdit, Send, Trash2, Edit2, AlertCircle, CalendarDays, MessageSquare } from 'lucide-react';
import { Card } from './ui/Card';
import { Button } from './ui/Button';
import { Input, Select, TextArea } from './ui/Input';
import { FormModal } from './ui/FormModal';
import { Badge, CheckboxGroup, DataState, IconButton, PageHeader, StatTiles } from './ui/Page';
import { useAuth } from '../contexts/AuthContext';
import { useFirestore } from '../hooks/useFirestore';
import { useForm } from '../hooks/useForm';
import { useDialog } from '../hooks/useDialog';
import { validationSchemas } from '../utils/validation';
import { formatDate } from '../utils/dateHelpers';
import { matches, openWhatsApp, today, toOptions } from '../utils/helpers';

const EMPTY = { title: '', content: '', type: '', priority: 'normal', targetAudience: [], status: 'published' };
const TYPES = [
  { value: 'general', label: '📢 Genel' }, { value: 'meeting', label: '👥 Toplantı' }, { value: 'event', label: '🎉 Etkinlik' },
  { value: 'payment', label: '💳 Ödeme' }, { value: 'holiday', label: '🏖️ Tatil' }
];
const PRIORITY = { normal: ['Normal', 'blue'], high: ['Yüksek', 'orange'], urgent: ['Acil', 'red'] };
const STATUS = [{ value: 'published', label: 'Yayında' }, { value: 'draft', label: 'Taslak' }];

const Announcements = () => {
  const { currentInstitution, canEdit } = useAuth();
  const editable = canEdit('announcements');
  // Düzenleme yetkisi olmayan yalnızca yayındakileri okuyabilir
  const { data: list, loading, error, add, update, remove } = useFirestore('announcements',
    editable ? { orderBy: ['date', 'desc'], limit: 200 } : { where: [['status', '==', 'published']] });
  const data = [...list].sort((a, b) => b.date.localeCompare(a.date));
  const { form, field, toggle, errors, reset, validate } = useForm(EMPTY, validationSchemas.announcement);
  const { confirm, run, dialog } = useDialog();
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [editing, setEditing] = useState(null);

  const filtered = data.filter((a) => matches(search, a.title, a.content)
    && (!typeFilter || a.type === typeFilter) && (!statusFilter || a.status === statusFilter));
  const published = data.filter((a) => a.status === 'published');

  const open = (item) => { reset({ ...EMPTY, ...item }); setEditing(item || {}); };
  const save = () => {
    if (!validate()) return false;
    return editing.id ? update(editing.id, form) : add({ ...form, date: today() });
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader title="Duyurular" description={editable ? 'Duyuruları kaydedin, WhatsApp üzerinden paylaşın' : 'Kurumunuzun yayındaki duyuruları'}>
        {editable && <Button icon={Plus} onClick={() => open()}>Yeni Duyuru</Button>}
      </PageHeader>

      <StatTiles items={[
        { label: 'Yayında', value: published.length, tone: 'purple', icon: Bell },
        ...(editable ? [{ label: 'Taslak', value: data.length - published.length, tone: 'blue', icon: FileEdit }] : []),
        { label: 'Bu Ay', value: published.filter((a) => a.date.slice(0, 7) === today().slice(0, 7)).length, tone: 'green', icon: CalendarDays },
        { label: 'Acil', value: published.filter((a) => a.priority === 'urgent').length, tone: 'red', icon: AlertCircle }
      ]} />

      <Card>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Input aria-label="Ara" placeholder="Duyuru ara..." value={search} onChange={(e) => setSearch(e.target.value)} icon={Search} />
          <Select placeholder="Tüm türler" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} options={TYPES} />
          {editable && <Select placeholder="Tüm durumlar" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} options={STATUS} />}
        </div>
      </Card>

      <DataState loading={loading} error={error} empty={!filtered.length} emptyText={data.length ? 'Filtrelere uyan duyuru yok.' : 'Henüz duyuru yok.'}>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {filtered.map((a) => (
            <Card key={a.id} className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge>{TYPES.find((t) => t.value === a.type)?.label}</Badge>
                {a.priority !== 'normal' && <Badge tone={PRIORITY[a.priority][1]}>{PRIORITY[a.priority][0]}</Badge>}
                {a.status === 'draft' && <Badge tone="yellow">Taslak</Badge>}
              </div>
              <div>
                <h3 className="text-lg font-semibold text-gray-800">{a.title}</h3>
                <p className="text-sm text-gray-500">{formatDate(a.date, 'long')}</p>
              </div>
              <p className="text-gray-700 text-sm whitespace-pre-line">{a.content}</p>
              <div className="flex flex-wrap gap-2">{a.targetAudience.map((t) => <Badge key={t} tone="purple">{t}</Badge>)}</div>
              {editable && <div className="flex items-center gap-2 pt-3 border-t border-gray-100">
                {a.status === 'draft'
                  ? <Button size="sm" variant="success" icon={Send} onClick={() => run(() => update(a.id, { status: 'published', date: today() }))}>Yayınla</Button>
                  : <Button size="sm" variant="outline" icon={MessageSquare} onClick={() => openWhatsApp('', `*${a.title}*\n\n${a.content}\n\n${currentInstitution.name}`)}>WhatsApp ile Paylaş</Button>}
                <span className="flex-1" />
                <IconButton icon={Edit2} label="Düzenle" onClick={() => open(a)} className="text-primary-600 hover:bg-primary-50" />
                <IconButton icon={Trash2} label="Sil" className="text-red-600 hover:bg-red-50" onClick={() => confirm({
                  title: 'Duyuruyu Sil', message: `"${a.title}" kalıcı olarak silinecek.`, action: () => remove(a.id)
                })} />
              </div>}
            </Card>
          ))}
        </div>
      </DataState>

      <FormModal isOpen={!!editing} onClose={() => setEditing(null)} onSubmit={save} title={editing?.id ? 'Duyuru Düzenle' : 'Yeni Duyuru'}>
        <Input label="Başlık" maxLength={100} {...field('title')} required />
        <TextArea label="İçerik" rows={5} {...field('content')} required />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Select label="Tür" options={TYPES} {...field('type')} required />
          <Select label="Öncelik" options={Object.entries(PRIORITY).map(([value, [label]]) => ({ value, label }))} {...field('priority')} />
          <Select label="Durum" options={STATUS} {...field('status')} />
        </div>
        <CheckboxGroup label="Hedef kitle *" options={toOptions(['Tüm Veliler', 'Tüm Personel', ...currentInstitution.classes])}
          selected={form.targetAudience} onToggle={(t) => toggle('targetAudience', t)} error={errors.targetAudience} />
      </FormModal>
      {dialog}
    </div>
  );
};

export default Announcements;

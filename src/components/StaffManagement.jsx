import React, { useState } from 'react';
import { increment } from 'firebase/firestore';
import { Users, Plus, Search, Phone, Mail, Clock, CalendarPlus, Edit2, Trash2, KeyRound, UserCheck, UserX, Check, X } from 'lucide-react';
import AccessModal from './AccessModal';
import { Card } from './ui/Card';
import { Button } from './ui/Button';
import { Input, Select } from './ui/Input';
import { FormModal } from './ui/FormModal';
import { Avatar, Badge, CheckboxGroup, DataState, IconButton, PageHeader, StatTiles } from './ui/Page';
import { useAuth } from '../contexts/AuthContext';
import { useFirestore } from '../hooks/useFirestore';
import { useForm } from '../hooks/useForm';
import { useDialog } from '../hooks/useDialog';
import { validationSchemas } from '../utils/validation';
import { formatDate } from '../utils/dateHelpers';
import { byName, matches, today, toOptions } from '../utils/helpers';
import { JOB_NAMES, jobRole, limitedAccess } from '../utils/permissions';

const EMPTY = {
  name: '', role: '', phone: '', email: '', startDate: '', schedule: '', assignedClasses: [],
  leaveBalance: 14, usedLeave: 0, performance: '', notes: '', status: 'active'
};
const EMPTY_LEAVE = { staffId: '', type: '', startDate: '', endDate: '', reason: '' };
const ANNUAL = 'Yıllık İzin';
const ROLES = toOptions(JOB_NAMES);
const LEAVE_TYPES = toOptions([ANNUAL, 'Sağlık İzni', 'Mazeret İzni', 'Ücretsiz İzin']);
const STATUS = [{ value: 'active', label: 'Çalışıyor' }, { value: 'passive', label: 'Ayrıldı' }];
const LEAVE_STATUS = { pending: ['Bekliyor', 'yellow'], approved: ['Onaylandı', 'green'], rejected: ['Reddedildi', 'red'] };

const countDays = (start, end) => Math.round((new Date(end) - new Date(start)) / 86400000) + 1;

const StaffManagement = () => {
  const { currentInstitution, managedJobs, grantLimit, canManageMember, canEdit, changeMember } = useAuth();
  const editable = canEdit('staff');
  const { data: staff, loading, error, add, update, remove, batch } = useFirestore('staff');
  const { data: leaves, add: addLeave, update: updateLeave } = useFirestore('leaves', { orderBy: ['startDate', 'desc'], limit: 100 });
  const { form, field, toggle, reset, validate } = useForm(EMPTY, validationSchemas.staff);
  const leave = useForm(EMPTY_LEAVE, validationSchemas.leave);
  const { confirm, notify, run, dialog } = useDialog();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('active');
  const [editing, setEditing] = useState(null);
  const [granting, setGranting] = useState(null); // { person, intro }: yetki penceresi
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaveError, setLeaveError] = useState('');

  const now = today();
  const onLeave = (id) => leaves.some((l) => l.staffId === id && l.status === 'approved' && l.startDate <= now && l.endDate >= now);
  const active = staff.filter((s) => s.status === 'active');
  const filtered = staff
    .filter((s) => matches(search, s.name, s.role, s.phone) && (!statusFilter || s.status === statusFilter))
    .sort(byName);

  const open = (person) => { reset({ ...EMPTY, ...person }); setEditing(person || {}); };

  /** Personelin uygulama hesabı (e-posta ile eşleşir); kurucu hesabı burada yönetilmez */
  const accountOf = (person) => {
    const email = person.email?.trim().toLowerCase();
    const found = email && Object.entries(currentInstitution.members).find(([, m]) => m.email === email && m.role !== 'owner');
    return found ? { uid: found[0], ...found[1] } : null;
  };
  const invitee = (person) => ({ name: person.name, email: person.email, phone: person.phone, job: person.role, classes: person.assignedClasses });
  const askClose = (account, reason) => confirm({
    title: 'Uygulama Girişini Kapat', confirmText: 'Evet, Kapat',
    message: `${reason} ${account.name} hâlâ uygulamaya girebiliyor. Girişi kapatılsın mı?`,
    action: () => changeMember(account.uid, null)
  });

  const save = async () => {
    if (!validate()) return false;
    const data = { ...form, leaveBalance: Number(form.leaveBalance) || 0, usedLeave: Number(form.usedLeave) || 0 };
    if (editing.id) await update(editing.id, data); else await add(data);
    const mayGrant = managedJobs.includes(data.role); // kurucu veya bu görev kendisine bağlı kişi

    const account = accountOf(data);
    if (data.status !== 'active') {
      if (account && canManageMember(account.uid)) askClose(account, 'Personel “Ayrıldı” olarak kaydedildi.');
    } else if (!editing.id && !account && mayGrant) {
      setGranting({ person: invitee(data), intro: 'Personel kaydedildi. Uygulamaya girecekse yetkilerini kontrol edip onaylayın. Girmeyecekse bu pencereyi iptal edin, hiçbir şey göremez.' });
    } else if (account && account.job !== data.role && mayGrant && canManageMember(account.uid)) {
      setGranting({
        person: { ...account, job: data.role, role: jobRole(data.role), classes: data.assignedClasses, ...limitedAccess(data.role, grantLimit(data.role)) },
        intro: `Görevi “${data.role}” oldu. Yetkileri yeni göreve göre hazırlandı; siz onaylayana kadar eski yetkileri geçerli.`
      });
    }
  };

  const openLeave = () => { leave.reset(EMPTY_LEAVE); setLeaveError(''); setLeaveOpen(true); };
  const saveLeave = () => {
    if (!leave.validate()) return false;
    const { startDate, endDate, staffId } = leave.form;
    if (endDate < startDate) { setLeaveError('Bitiş tarihi başlangıçtan önce olamaz.'); return false; }
    return addLeave({
      ...leave.form, days: countDays(startDate, endDate), status: 'pending',
      staffName: staff.find((s) => s.id === staffId).name
    });
  };

  // Yıllık izin onayı ile kullanılan gün aynı anda yazılır.
  const approve = (l) => run(() => batch([
    { type: 'update', collection: 'leaves', id: l.id, data: { status: 'approved' } },
    ...(l.type === ANNUAL && staff.some((s) => s.id === l.staffId)
      ? [{ type: 'update', id: l.staffId, data: { usedLeave: increment(l.days) } }] : [])
  ]));

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader title="Personel" description="Personel kayıtları ve izin takibi">
        {editable && <>
        <Button variant="outline" icon={CalendarPlus} onClick={openLeave} disabled={!active.length}>İzin Gir</Button>
        <Button icon={Plus} onClick={() => open()}>Yeni Personel</Button>
        </>}
      </PageHeader>

      <StatTiles items={[
        { label: 'Toplam Kayıt', value: staff.length, tone: 'blue', icon: Users },
        { label: 'Çalışan', value: active.length, tone: 'green', icon: UserCheck },
        { label: 'Bugün İzinli', value: active.filter((s) => onLeave(s.id)).length, tone: 'yellow', icon: UserX },
        { label: 'Bekleyen İzin', value: leaves.filter((l) => l.status === 'pending').length, tone: 'orange', icon: Clock }
      ]} />

      <Card>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input aria-label="Ara" placeholder="Ad, görev veya telefon ara..." value={search} onChange={(e) => setSearch(e.target.value)} icon={Search} />
          <Select placeholder="Tüm durumlar" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} options={STATUS} />
        </div>
      </Card>

      <DataState loading={loading} error={error} empty={!filtered.length} emptyText={staff.length ? 'Filtrelere uyan personel yok.' : 'Henüz personel yok.'}>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {filtered.map((s) => (
            <Card key={s.id} className="space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <Avatar name={s.name} />
                  <div>
                    <h3 className="font-semibold text-gray-800">{s.name}</h3>
                    <p className="text-sm text-gray-600">{s.role}</p>
                  </div>
                </div>
                {s.status !== 'active' ? <Badge>Ayrıldı</Badge> : onLeave(s.id) ? <Badge tone="yellow">İzinli</Badge> : <Badge tone="green">Çalışıyor</Badge>}
              </div>
              <div className="space-y-1 text-sm text-gray-600">
                <p className="flex items-center gap-2"><Phone size={14} /> {s.phone}</p>
                {s.email && <p className="flex items-center gap-2 truncate"><Mail size={14} /> {s.email}</p>}
                {s.schedule && <p className="flex items-center gap-2"><Clock size={14} /> {s.schedule}</p>}
                <p className="text-xs text-gray-500">İşe başlama: {formatDate(s.startDate)}{s.performance && ` • Performans: ${s.performance}`}</p>
              </div>
              <div className="flex flex-wrap gap-2">{s.assignedClasses.map((c) => <Badge key={c} tone="purple">{c}</Badge>)}</div>
              <div className="flex items-center justify-between pt-3 border-t border-gray-100">
                <p className="text-sm text-gray-600">Yıllık izin: <strong>{s.leaveBalance - s.usedLeave}</strong> gün kaldı ({s.usedLeave}/{s.leaveBalance})</p>
                <div className="flex">
                  {s.status === 'active' && (accountOf(s) ? canManageMember(accountOf(s).uid) : managedJobs.includes(s.role)) && (
                    <IconButton icon={KeyRound} label={accountOf(s) ? 'Uygulama yetkileri' : 'Giriş yetkisi ver'} className={accountOf(s) ? 'text-green-600 hover:bg-green-50' : 'text-gray-400 hover:bg-gray-100'}
                      onClick={() => setGranting({ person: accountOf(s) || invitee(s) })} />
                  )}
                  {editable && <><IconButton icon={Edit2} label="Düzenle" onClick={() => open(s)} className="text-primary-600 hover:bg-primary-50" />
                  <IconButton icon={Trash2} label="Sil" className="text-red-600 hover:bg-red-50" onClick={() => confirm({
                    title: 'Personeli Sil',
                    message: `${s.name} kalıcı olarak silinecek. İşten ayrılanlar için durumu "Ayrıldı" yapmanız önerilir.${accountOf(s) && canManageMember(accountOf(s).uid) ? ' Uygulama girişi de kapatılır.' : ''}`,
                    action: async () => {
                      await remove(s.id);
                      const account = accountOf(s);
                      if (account && canManageMember(account.uid)) await changeMember(account.uid, null);
                    }
                  })} /></>}
                </div>
              </div>
            </Card>
          ))}
        </div>
      </DataState>

      {leaves.length > 0 && (
        <Card>
          <h3 className="text-lg font-semibold text-gray-800 mb-3">İzinler</h3>
          <ul className="divide-y divide-gray-100">
            {leaves.map((l) => (
              <li key={l.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-medium text-gray-800">{l.staffName} <span className="font-normal text-gray-500">• {l.type}</span></p>
                  <p className="text-sm text-gray-600">{formatDate(l.startDate)} – {formatDate(l.endDate)} ({l.days} gün){l.reason && ` • ${l.reason}`}</p>
                </div>
                {l.status === 'pending' && editable ? (
                  <div className="flex gap-2">
                    <Button size="sm" variant="success" icon={Check} onClick={() => approve(l)}>Onayla</Button>
                    <Button size="sm" variant="outline" icon={X} onClick={() => run(() => updateLeave(l.id, { status: 'rejected' }))}>Reddet</Button>
                  </div>
                ) : <Badge tone={LEAVE_STATUS[l.status][1]}>{LEAVE_STATUS[l.status][0]}</Badge>}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <FormModal isOpen={!!editing} onClose={() => setEditing(null)} onSubmit={save} title={editing?.id ? 'Personel Düzenle' : 'Yeni Personel'}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input label="Ad Soyad" {...field('name')} required />
          <Select label="Görev" options={ROLES} {...field('role')} required />
          <Input label="Telefon" type="tel" placeholder="0532 111 2233" {...field('phone')} required />
          <Input label="E-posta" type="email" {...field('email')} />
          <Input label="İşe Başlama Tarihi" type="date" {...field('startDate')} required />
          <Input label="Çalışma Saatleri" placeholder="Pazartesi-Cuma 08:00-17:00" {...field('schedule')} />
          <Input label="Yıllık İzin Hakkı (gün)" type="number" min="0" {...field('leaveBalance')} />
          <Input label="Kullanılan İzin (gün)" type="number" min="0" {...field('usedLeave')} />
          <Select label="Performans" placeholder="Değerlendirilmedi" options={toOptions(['Mükemmel', 'İyi', 'Orta'])} {...field('performance')} />
          <Select label="Durum" options={STATUS} {...field('status')} />
        </div>
        <CheckboxGroup label="Sınıfları" options={toOptions(currentInstitution.classes)} selected={form.assignedClasses} onToggle={(c) => toggle('assignedClasses', c)} emptyText="Kurum Ayarları bölümünden sınıf ekleyin." />
        <Input label="Notlar" {...field('notes')} />
        <p className="text-sm text-gray-500">{managedJobs.includes(form.role) ? 'Kaydettikten sonra uygulamaya giriş yetkisi sorulur.' : 'Bu kayıt tek başına uygulamaya giriş açmaz; giriş yetkisini kurucu veya bu görevin bağlı olduğu kişi verir.'}</p>
      </FormModal>

      {granting && <AccessModal {...granting} onClose={() => setGranting(null)}
        onSaved={() => notify(granting.person.uid ? 'Yetkiler kaydedildi' : 'Davet hazır', granting.person.uid ? 'Yeni yetkiler hemen geçerli.' : 'Bağlantıyı “Ekip ve Yetkiler” sayfasından kişiye gönderin.')} />}

      <FormModal isOpen={leaveOpen} onClose={() => setLeaveOpen(false)} onSubmit={saveLeave} title="İzin Gir" size="md">
        <Select label="Personel" options={[...active].sort(byName).map((s) => ({ value: s.id, label: s.name }))} {...leave.field('staffId')} required />
        <Select label="İzin Türü" options={LEAVE_TYPES} {...leave.field('type')} required />
        <div className="grid grid-cols-2 gap-4">
          <Input label="Başlangıç" type="date" {...leave.field('startDate')} required />
          <Input label="Bitiş" type="date" {...leave.field('endDate')} required />
        </div>
        {leaveError && <p role="alert" className="text-sm text-red-600">{leaveError}</p>}
        <Input label="Açıklama" {...leave.field('reason')} />
        <p className="text-sm text-gray-500">Süre, hafta sonları dahil takvim günü olarak hesaplanır.</p>
      </FormModal>
      {dialog}
    </div>
  );
};

export default StaffManagement;

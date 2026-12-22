import React, { useState } from 'react';
import { Copy, Edit2, MessageSquare, Trash2, UserPlus } from 'lucide-react';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { Input, Select } from './ui/Input';
import { FormModal } from './ui/FormModal';
import { Avatar, Badge, CheckboxGroup, DataState, IconButton, PageHeader } from './ui/Page';
import { useAuth } from '../contexts/AuthContext';
import { useFirestore } from '../hooks/useFirestore';
import { useForm } from '../hooks/useForm';
import { useDialog } from '../hooks/useDialog';
import { validators } from '../utils/validation';
import { ROLES } from '../utils/roles';
import { APP_NAME } from '../brand';
import { addDays, formatDate } from '../utils/dateHelpers';
import { byName, openWhatsApp, toOptions } from '../utils/helpers';

const EMPTY = { name: '', email: '', role: 'teacher', classes: [] };
const SCHEMA = {
  name: [validators.required('Ad soyad zorunludur')],
  email: [validators.required('E-posta zorunludur'), validators.email()]
};
const INVITE_DAYS = 7;
const TONES = { owner: 'purple', manager: 'blue', teacher: 'green' };

const TeamManagement = () => {
  const { currentUser, currentInstitution, role, changeMember } = useAuth();
  const { data: invites, loading, error, set, newId, remove } = useFirestore('invites');
  const { form, field, toggle, reset, validate } = useForm(EMPTY, SCHEMA);
  const { confirm, notify, run, dialog } = useDialog();
  const [editing, setEditing] = useState(null); // {}: yeni davet, { uid }: üye

  const members = Object.entries(currentInstitution.members).map(([uid, m]) => ({ uid, ...m })).sort(byName);
  // Kurucu herkesi, müdür yalnızca çalışanları yönetir (firestore.rules ile aynı)
  const manageable = role === 'owner' ? ['manager', 'teacher'] : ['teacher'];
  const classText = (m) => (m.role === 'teacher' ? m.classes.join(', ') || 'Sınıf atanmadı' : 'Tüm sınıflar');
  const link = (invite) => `${window.location.origin}/davet/${currentInstitution.id}/${invite.id}`;

  const open = (member) => { reset({ ...EMPTY, ...member }); setEditing(member || {}); };

  const save = async () => {
    if (!validate()) return false;
    const access = { role: form.role, classes: form.role === 'teacher' ? form.classes : [] };
    if (editing.uid) return changeMember(editing.uid, access);
    const email = form.email.trim().toLowerCase();
    if (members.some((m) => m.email === email)) {
      throw Object.assign(new Error('member'), { userMessage: 'Bu e-posta zaten ekibinizde.' });
    }
    await set(newId(), {
      ...access, name: form.name.trim(), email, institutionName: currentInstitution.name,
      expiresAt: addDays(new Date(), INVITE_DAYS)
    });
  };

  const copy = (invite) => run(async () => {
    await navigator.clipboard.writeText(link(invite));
    notify('Bağlantı kopyalandı', `${invite.name} kişisine gönderin. Bağlantı yalnızca ${invite.email} hesabıyla çalışır.`);
  });

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader title="Ekip ve Yetkiler" description="Uygulamaya giriş yapabilen kişiler">
        <Button icon={UserPlus} onClick={() => open()}>Kişi Davet Et</Button>
      </PageHeader>

      <Card>
        <ul className="divide-y divide-gray-100">
          {members.map((m) => (
            <li key={m.uid} className="flex flex-wrap items-center gap-3 py-3">
              <Avatar name={m.name} />
              <div className="flex-1 min-w-[160px]">
                <p className="font-medium text-gray-800">{m.name}{m.uid === currentUser.uid && ' (siz)'}</p>
                <p className="text-sm text-gray-500 break-all">{m.email} • {classText(m)}</p>
              </div>
              <Badge tone={TONES[m.role]}>{ROLES[m.role]}</Badge>
              {manageable.includes(m.role) && m.uid !== currentUser.uid && (
                <div className="flex">
                  <IconButton icon={Edit2} label={`${m.name} yetkisini düzenle`} onClick={() => open(m)} className="text-purple-600 hover:bg-purple-50" />
                  <IconButton icon={Trash2} label={`${m.name} kişisini çıkar`} className="text-red-600 hover:bg-red-50" onClick={() => confirm({
                    title: 'Kişiyi Çıkar', confirmText: 'Evet, Çıkar', message: `${m.name} artık bu kurumun kayıtlarını göremeyecek. Girdiği kayıtlar silinmez.`,
                    action: () => changeMember(m.uid, null)
                  })} />
                </div>
              )}
            </li>
          ))}
        </ul>
      </Card>

      <DataState loading={loading} error={error}>
        {invites.length > 0 && (
          <Card>
            <h3 className="font-semibold text-gray-800 mb-1">Bekleyen davetler</h3>
            <p className="text-sm text-gray-500 mb-3">E-posta otomatik gönderilmez. Bağlantıyı kişiye siz iletin.</p>
            <ul className="divide-y divide-gray-100">
              {[...invites].sort(byName).map((i) => (
                <li key={i.id} className="flex flex-wrap items-center gap-3 py-3">
                  <div className="flex-1 min-w-[180px]">
                    <p className="font-medium text-gray-800">{i.name} <Badge tone={TONES[i.role]}>{ROLES[i.role]}</Badge></p>
                    <p className="text-sm text-gray-500 break-all">
                      {i.email} • {i.expiresAt.toDate() < new Date() ? 'Süresi doldu' : `Son gün: ${formatDate(i.expiresAt.toDate())}`}
                    </p>
                  </div>
                  <Button size="sm" variant="outline" icon={Copy} onClick={() => copy(i)}>Bağlantıyı Kopyala</Button>
                  <IconButton icon={MessageSquare} label="WhatsApp ile gönder" className="text-green-600 hover:bg-green-50"
                    onClick={() => openWhatsApp('', `Merhaba ${i.name}, ${currentInstitution.name} sizi ${APP_NAME} uygulamasına davet etti. ${i.email} adresinizle katılın:\n${link(i)}`)} />
                  <IconButton icon={Trash2} label={`${i.name} davetini iptal et`} className="text-red-600 hover:bg-red-50" onClick={() => run(() => remove(i.id))} />
                </li>
              ))}
            </ul>
          </Card>
        )}
      </DataState>

      <FormModal isOpen={!!editing} onClose={() => setEditing(null)} onSubmit={save} size="md"
        title={editing?.uid ? `${editing.name} – Yetki` : 'Kişi Davet Et'} submitText={editing?.uid ? 'Kaydet' : 'Davet Oluştur'}>
        {!editing?.uid && <Input label="Ad Soyad" maxLength={100} {...field('name')} required />}
        {!editing?.uid && <Input label="E-posta" type="email" {...field('email')} required />}
        <Select label="Yetki" options={manageable.map((r) => ({ value: r, label: ROLES[r] }))} {...field('role')} />
        <p className="text-sm text-gray-500">
          {form.role === 'teacher'
            ? 'Yalnızca seçtiğiniz sınıflarda yoklama ve günlük rapor girer; ödemeleri ve personeli göremez.'
            : 'Kurumun tüm kayıtlarını yönetir.'}
        </p>
        {form.role === 'teacher' && (
          <CheckboxGroup label="Sınıflar" options={toOptions(currentInstitution.classes)} selected={form.classes}
            onToggle={(c) => toggle('classes', c)} emptyText="Önce Kurum Ayarları bölümünden sınıf ekleyin." />
        )}
      </FormModal>
      {dialog}
    </div>
  );
};

export default TeamManagement;

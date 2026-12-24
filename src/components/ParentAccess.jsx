import React, { useState } from 'react';
import { Copy, Edit2, MessageSquare, Trash2 } from 'lucide-react';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { FormModal } from './ui/FormModal';
import { Input, Select } from './ui/Input';
import { Badge, CheckboxGroup, IconButton } from './ui/Page';
import { APP_NAME } from '../brand';
import { useAuth } from '../contexts/AuthContext';
import { useDialog } from '../hooks/useDialog';
import { useFirestore } from '../hooks/useFirestore';
import { useForm } from '../hooks/useForm';
import { usePortal } from '../hooks/usePortal';
import { addDays, formatDate } from '../utils/dateHelpers';
import { byName, openWhatsApp, toE164, toOptions } from '../utils/helpers';
import { RELATIONS, SECTIONS } from '../utils/portal';
import { validators } from '../utils/validation';

const SCHEMA = {
  name: [validators.required('Ad soyad zorunludur')],
  email: [validators.required('Veli bu e-posta ile giriş yapacak'), validators.email()],
  phone: [validators.required('Şifre oluşturma kodu bu telefona gider'), validators.phone()],
  relation: [validators.required('Yakınlığını seçin')]
};

const LoginModal = ({ person, students, onClose, onSave }) => {
  const { form, field, setField, toggle, validate } = useForm({ canMessage: true, ...person }, person.id ? { name: SCHEMA.name, relation: SCHEMA.relation } : SCHEMA);
  const save = () => {
    if (!validate()) return false;
    if (!form.children.length || form.children.length > 10) throw Object.assign(new Error('form'), { userMessage: 'En az bir, en çok on çocuk seçin.' });
    return onSave({ name: form.name.trim(), email: form.email.trim().toLowerCase(), phone: toE164(form.phone), relation: form.relation, children: form.children, canMessage: form.canMessage });
  };
  return (
    <FormModal isOpen onClose={onClose} onSubmit={save} title={person.id ? `${person.name} – Veli Girişi` : 'Veli Girişi Ver'} submitText={person.id ? 'Kaydet' : 'Davet Oluştur'}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Input label="Ad Soyad" maxLength={100} {...field('name')} required />
        <Select label="Yakınlık" options={toOptions(RELATIONS)} {...field('relation')} required />
      </div>
      {!person.id && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input label="E-posta" type="email" placeholder="Bu adresle giriş yapacak" {...field('email')} required />
          <Input label="Cep telefonu" type="tel" placeholder="0532 111 2233" {...field('phone')} required />
        </div>
      )}
      <CheckboxGroup label="Hangi çocukları görsün?" selected={form.children} onToggle={(id) => toggle('children', id)} emptyText="Aktif öğrenci yok."
        options={students.map((s) => ({ value: s.id, label: `${s.name} (${s.className})` }))} />
      <label className="flex items-start gap-2 text-sm text-gray-700">
        <input type="checkbox" checked={form.canMessage} onChange={(e) => setField('canMessage', e.target.checked)} className="mt-0.5 w-4 h-4 accent-primary-600" />
        <span>Okula mesaj yazabilsin. Kapalıyken yalnızca hazır bildirim (“gelmeyecek”, “ilacı var” gibi) gönderebilir.</span>
      </label>
      {!person.id && <p className="text-sm text-gray-500">Anne ve babaya ayrı ayrı giriş verebilirsiniz; e-postaları ve telefonları farklı olmalıdır. Her biri yalnızca seçtiğiniz çocukları görür.</p>}
    </FormModal>
  );
};

/** Kurucunun veli girişi yönetimi. invite: veli kartından gelen hazır bilgiler */
const ParentAccess = ({ students, invite, onInviteClose }) => {
  const { currentInstitution } = useAuth();
  const { portal, saved, savePortal } = usePortal();
  const { data: guardians, update, remove } = useFirestore('guardians');
  const { data: invites, set, newId, remove: cancel } = useFirestore('guardianInvites');
  const { confirm, notify, run, dialog } = useDialog();
  const [editing, setEditing] = useState(null);

  const active = students.filter((s) => s.status === 'active').sort(byName);
  const childNames = (ids) => students.filter((s) => ids.includes(s.id)).map((s) => s.name).join(', ') || 'Çocuk seçilmedi';
  const link = (i) => `${window.location.origin}/veli-davet/${currentInstitution.id}/${i.id}`;

  const create = async (data) => {
    if (guardians.some((g) => g.email === data.email)) throw Object.assign(new Error('guardian'), { userMessage: 'Bu e-postanın zaten veli girişi var. Çocuklarını listeden düzenleyin.' });
    if (!saved) await savePortal();
    await set(newId(), { ...data, institutionName: currentInstitution.name, expiresAt: addDays(new Date(), 7) });
    notify('Davet hazır', 'Aşağıdaki “Bekleyen veli davetleri” bölümünden bağlantıyı veliye gönderin.');
  };

  return (
    <>
      <Card className="space-y-4">
        <div>
          <h3 className="font-semibold text-gray-800">Veliler uygulamada ne görsün?</h3>
          <p className="text-sm text-gray-500">Her veli yalnızca kendi çocuğunu görür. Değişiklik hemen geçerli olur.</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
          {SECTIONS.map((s) => (
            <label key={s.id} className="flex items-start gap-2 p-3 border border-gray-200 rounded-lg hover:bg-gray-50 cursor-pointer">
              <input type="checkbox" checked={!!portal.open[s.id]} onChange={(e) => run(() => savePortal({ open: { ...portal.open, [s.id]: e.target.checked } }))} className="mt-1 w-4 h-4 accent-primary-600" />
              <span><span className="block text-sm font-medium text-gray-800">{s.label}</span><span className="block text-xs text-gray-500">{s.hint}</span></span>
            </label>
          ))}
        </div>
      </Card>

      {invites.length > 0 && (
        <Card>
          <h3 className="font-semibold text-gray-800">Bekleyen veli davetleri</h3>
          <ul className="divide-y divide-gray-100">
            {[...invites].sort(byName).map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="flex-1 min-w-[180px]">
                  <p className="font-medium text-gray-800">{i.name} <Badge>{i.relation}</Badge></p>
                  <p className="text-sm text-gray-500 break-all">{i.email} • {childNames(i.children)} • {i.expiresAt.toDate() < new Date() ? 'Süresi doldu' : `Son gün: ${formatDate(i.expiresAt.toDate())}`}</p>
                </div>
                <Button size="sm" variant="success" icon={MessageSquare} onClick={() => openWhatsApp(i.phone, `Merhaba ${i.name}, ${currentInstitution.name} sizi ${APP_NAME} uygulamasına davet etti. ${i.email} adresinizle katılın:\n${link(i)}`)}>WhatsApp ile Gönder</Button>
                <IconButton icon={Copy} label={`${i.name} bağlantısını kopyala`} onClick={() => run(async () => { await navigator.clipboard.writeText(link(i)); notify('Bağlantı kopyalandı', `Yalnızca ${i.email} hesabıyla çalışır.`); })} />
                <IconButton icon={Trash2} label={`${i.name} davetini iptal et`} className="text-red-600 hover:bg-red-50" onClick={() => run(() => cancel(i.id))} />
              </li>
            ))}
          </ul>
        </Card>
      )}

      {guardians.length > 0 && (
        <Card>
          <h3 className="font-semibold text-gray-800">Girişi olan veliler</h3>
          <ul className="divide-y divide-gray-100">
            {[...guardians].sort(byName).map((g) => (
              <li key={g.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="flex-1 min-w-[180px]">
                  <p className="font-medium text-gray-800">{g.name} <Badge>{g.relation}</Badge></p>
                  <p className="text-sm text-gray-500 break-all">{g.email} • {childNames(g.children)}</p>
                </div>
                <Badge tone={g.canMessage ? 'green' : 'gray'}>{g.canMessage ? 'Mesaj yazabilir' : 'Yalnızca hazır bildirim'}</Badge>
                <IconButton icon={Edit2} label={`${g.name} girişini düzenle`} className="text-primary-600 hover:bg-primary-50" onClick={() => setEditing(g)} />
                <IconButton icon={Trash2} label={`${g.name} girişini kapat`} className="text-red-600 hover:bg-red-50" onClick={() => confirm({
                  title: 'Veli Girişini Kapat', confirmText: 'Evet, Kapat', message: `${g.name} artık hiçbir kaydı göremeyecek ve mesaj yazamayacak. Yazdığı mesajlar sizde kalır.`, action: () => remove(g.id)
                })} />
              </li>
            ))}
          </ul>
        </Card>
      )}

      {invite && <LoginModal person={invite} students={active} onClose={onInviteClose} onSave={create} />}
      {editing && <LoginModal person={editing} students={active} onClose={() => setEditing(null)}
        onSave={({ name, relation, children, canMessage }) => update(editing.id, { name, relation, children, canMessage })} />}
      {dialog}
    </>
  );
};

export default ParentAccess;

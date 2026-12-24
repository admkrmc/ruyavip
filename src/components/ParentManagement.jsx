import React, { useState } from 'react';
import { Search, Plus, Edit2, Trash2, Phone, Mail, Smartphone, MessageSquare, Download } from 'lucide-react';
import ParentAccess from './ParentAccess';
import { Card } from './ui/Card';
import { Button } from './ui/Button';
import { Input, Select } from './ui/Input';
import { FormModal } from './ui/FormModal';
import { Avatar, Badge, CheckboxGroup, DataState, IconButton, PageHeader } from './ui/Page';
import { useAuth } from '../contexts/AuthContext';
import { useFirestore } from '../hooks/useFirestore';
import { useForm } from '../hooks/useForm';
import { useDialog } from '../hooks/useDialog';
import { validationSchemas } from '../utils/validation';
import { byName, downloadCsv, matches, openWhatsApp, today, toOptions } from '../utils/helpers';

const EMPTY = {
  name: '', phone: '', email: '', relationship: '', workPhone: '', emergencyContact: '', emergencyPhone: '',
  address: '', notes: '', studentIds: []
};
const RELATIONSHIPS = toOptions(['Anne', 'Baba', 'Büyükanne', 'Büyükbaba', 'Vasi', 'Diğer']);

const ParentManagement = () => {
  const { canEdit, isOwner: owner, support } = useAuth();
  const isOwner = owner && !support; // veli girişleri destek görünümünde gösterilmez
  const editable = canEdit('parents');
  const { data: parents, loading, error, add, update, remove } = useFirestore('parents');
  const { data: students } = useFirestore('students');
  const { form, field, toggle, reset, validate } = useForm(EMPTY, validationSchemas.parent);
  const { confirm, dialog } = useDialog();
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null);
  const [invite, setInvite] = useState(null); // veli girişi penceresi (yalnızca kurucu)

  const childrenOf = (parent) => students.filter((s) => parent.studentIds.includes(s.id));
  const filtered = parents
    .filter((p) => matches(search, p.name, p.phone, p.email, ...childrenOf(p).map((s) => s.name)))
    .sort(byName);

  const open = (parent) => { reset({ ...EMPTY, ...parent }); setEditing(parent || {}); };
  const save = () => {
    if (!validate()) return false;
    return editing.id ? update(editing.id, form) : add(form);
  };

  const exportList = () => downloadCsv(
    `veliler-${today()}`,
    ['Ad Soyad', 'Yakınlık', 'Telefon', 'E-posta', 'Öğrenciler', 'Acil Durum Kişisi', 'Acil Durum Telefonu', 'Adres'],
    filtered.map((p) => [p.name, p.relationship, p.phone, p.email, childrenOf(p).map((s) => s.name).join(', '), p.emergencyContact, p.emergencyPhone, p.address])
  );

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader title="Veliler" description={`${parents.length} veli kayıtlı`}>
        {editable && <Button variant="outline" icon={Download} onClick={exportList} disabled={!filtered.length}>Excel İndir</Button>}
        {isOwner && <Button variant="secondary" icon={Smartphone} onClick={() => setInvite({ name: '', phone: '', email: '', relation: '', children: [] })}>Veli Girişi Ver</Button>}
        {editable && <Button icon={Plus} onClick={() => open()}>Yeni Veli</Button>}
      </PageHeader>

      {isOwner && <ParentAccess students={students} invite={invite} onInviteClose={() => setInvite(null)} />}

      <Card>
        <Input aria-label="Ara" placeholder="Veli, öğrenci, telefon veya e-posta ara..." value={search} onChange={(e) => setSearch(e.target.value)} icon={Search} />
      </Card>

      <DataState loading={loading} error={error} empty={!filtered.length}
        emptyText={parents.length ? 'Aramaya uyan veli yok.' : 'Henüz veli yok. Öğrenci eklediğinizde velisi de otomatik oluşturulur.'}>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {filtered.map((p) => (
            <Card key={p.id} className="space-y-4">
              <div className="flex items-center gap-3">
                <Avatar name={p.name} />
                <div>
                  <h3 className="font-semibold text-gray-800">{p.name}</h3>
                  <p className="text-xs text-gray-500">{p.relationship || 'Yakınlık belirtilmedi'}</p>
                </div>
              </div>
              <div className="space-y-2 pt-3 border-t border-gray-100 text-sm text-gray-600">
                <p className="flex items-center gap-2"><Phone size={16} className="text-primary-600" /> {p.phone}</p>
                {p.email && <a href={`mailto:${p.email}`} className="flex items-center gap-2 truncate hover:text-primary-600"><Mail size={16} className="text-primary-600" /> {p.email}</a>}
              </div>
              <div className="flex flex-wrap gap-2">
                {childrenOf(p).map((s) => <Badge key={s.id} tone="purple">{s.name}</Badge>)}
              </div>
              {isOwner && <Button size="sm" variant="secondary" icon={Smartphone} className="w-full" onClick={() => setInvite({ name: p.name, phone: p.phone, email: p.email || '', relation: p.relationship || '', children: p.studentIds.filter((id) => students.some((s) => s.id === id && s.status === 'active')) })}>Giriş Ver</Button>}
              <div className="flex items-center gap-2 pt-3 border-t border-gray-100">
                <a href={`tel:${p.phone.replace(/\s/g, '')}`} className="flex-1 flex items-center justify-center gap-2 px-3 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg text-sm font-medium"><Phone size={16} /> Ara</a>
                <button type="button" onClick={() => openWhatsApp(p.phone)} className="flex-1 flex items-center justify-center gap-2 px-3 py-2 bg-green-50 hover:bg-green-100 text-green-700 rounded-lg text-sm font-medium"><MessageSquare size={16} /> WhatsApp</button>
                {editable && <><IconButton icon={Edit2} label="Düzenle" onClick={() => open(p)} className="text-primary-600 hover:bg-primary-50" />
                <IconButton icon={Trash2} label="Sil" className="text-red-600 hover:bg-red-50" onClick={() => confirm({
                  title: 'Veliyi Sil',
                  message: `${p.name} kalıcı olarak silinecek. Öğrenci kaydı silinmez.`,
                  action: () => remove(p.id)
                })} /></>}
              </div>
            </Card>
          ))}
        </div>
      </DataState>

      <FormModal isOpen={!!editing} onClose={() => setEditing(null)} onSubmit={save} title={editing?.id ? 'Veli Düzenle' : 'Yeni Veli'}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input label="Ad Soyad" {...field('name')} required />
          <Select label="Yakınlık" options={RELATIONSHIPS} {...field('relationship')} />
          <Input label="Cep Telefonu" type="tel" placeholder="0532 111 2233" {...field('phone')} required />
          <Input label="E-posta" type="email" {...field('email')} />
          <Input label="İş Telefonu" type="tel" {...field('workPhone')} />
          <Input label="Adres" {...field('address')} />
          <Input label="Acil Durum Kişisi" {...field('emergencyContact')} />
          <Input label="Acil Durum Telefonu" type="tel" {...field('emergencyPhone')} />
        </div>
        <CheckboxGroup
          label="Öğrencileri" selected={form.studentIds} onToggle={(id) => toggle('studentIds', id)} emptyText="Henüz öğrenci yok."
          options={[...students].sort(byName).map((s) => ({ value: s.id, label: `${s.name} (${s.className})` }))}
        />
        <Input label="Notlar" {...field('notes')} />
      </FormModal>
      {dialog}
    </div>
  );
};

export default ParentManagement;

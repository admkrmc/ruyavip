import React, { useState } from 'react';
import { Search, Plus, Edit2, Trash2, Eye, Download, AlertTriangle, GraduationCap, UserCheck, School, Cake } from 'lucide-react';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { Input, Select } from './ui/Input';
import { Modal } from './ui/Modal';
import { FormModal } from './ui/FormModal';
import { Avatar, Badge, DataState, IconButton, PageHeader, StatTiles, Table } from './ui/Page';
import { useAuth } from '../contexts/AuthContext';
import { useFirestore } from '../hooks/useFirestore';
import { useForm } from '../hooks/useForm';
import { useDialog } from '../hooks/useDialog';
import { validationSchemas } from '../utils/validation';
import { extraSeatPrice } from '../utils/billing';
import { listAdd, listRemove } from '../services/firestore';
import { calculateAge, formatDate } from '../utils/dateHelpers';
import { byName, downloadCsv, matches, money, normalizePhone, today, toOptions } from '../utils/helpers';

const EMPTY = {
  name: '', birthDate: '', className: '', parent: '', phone: '', address: '', allergies: '', notes: '', status: 'active'
};
const STATUS = [{ value: 'active', label: 'Aktif' }, { value: 'passive', label: 'Pasif' }];

const StudentManagement = () => {
  const { currentInstitution, billing, myClasses, canEdit } = useAuth();
  const editable = canEdit('students');
  const { data: students, loading, error, newId, batch } = useFirestore('students');
  const { data: parents, loading: parentsLoading } = useFirestore('parents');
  const { form, field, reset, validate } = useForm(EMPTY, validationSchemas.student);
  const { confirm, dialog } = useDialog();

  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('active');
  const [editing, setEditing] = useState(null); // null: kapalı, {}: yeni kayıt
  const [viewing, setViewing] = useState(null);

  const classes = toOptions(myClasses);
  const filtered = students
    .filter((s) => matches(search, s.name, s.parent, s.phone)
      && (!classFilter || s.className === classFilter)
      && (!statusFilter || s.status === statusFilter))
    .sort(byName);

  const active = students.filter((s) => s.status === 'active');
  const averageAge = active.length
    ? (active.reduce((sum, s) => sum + calculateAge(s.birthDate), 0) / active.length).toFixed(1)
    : '-';

  const open = (student) => { reset({ ...EMPTY, ...student }); setEditing(student || {}); };

  // Aktif öğrenci sayısı kurumun öğrenci hakkıyla sınırlıdır; güvenlik kuralları da aynı listeyi denetler.
  const seatOp = (id, isActive) => ({
    type: 'update', path: 'billing', id: currentInstitution.id, data: { activeIds: isActive ? listAdd(id) : listRemove(id) }
  });
  const checkSeat = () => {
    if (billing.left > 0) return;
    const full = `Öğrenci hakkınız doldu (${billing.used}/${billing.seats}).`;
    const next = billing.trial
      ? 'Deneme süresinde daha fazla aktif öğrenci eklenemez.'
      : `Ek öğrenci dönem sonuna kadar ${money(extraSeatPrice(billing.validUntil))}. Aboneliğim sayfasına bakın.`;
    throw Object.assign(new Error('seats'), { userMessage: `${full} ${next} Ayrılan bir öğrenciyi pasif yaparak da yer açabilirsiniz.` });
  };

  // Alerjinin mutfağın da görebildiği kopyası öğrenciyle birlikte yazılır.
  const careOp = (id) => (form.status === 'active' && form.allergies.trim()
    ? { type: 'set', collection: 'careNotes', id, data: { name: form.name, className: form.className, allergies: form.allergies.trim() } }
    : { type: 'delete', collection: 'careNotes', id });

  // Velinin görebildiği kart: yalnızca ad ve sınıf
  const childOp = (id) => (form.status === 'active'
    ? { type: 'set', collection: 'childCards', id, data: { studentId: id, name: form.name, className: form.className } }
    : { type: 'delete', collection: 'childCards', id });

  const save = async () => {
    if (!validate()) return false;
    const id = editing.id || newId();
    const isActive = form.status === 'active';
    if (isActive && !billing.activeIds.includes(id)) checkSeat();
    const seat = seatOp(id, isActive);
    if (editing.id) return batch([{ type: 'update', id, data: form }, seat, careOp(id), childOp(id)]);

    // Yeni öğrenci: velisi telefonla eşleşiyorsa bağla, yoksa veli kaydını da oluştur.
    const parent = parents.find((p) => normalizePhone(p.phone) === normalizePhone(form.phone));
    await batch([
      { type: 'set', id, data: form }, seat, careOp(id), childOp(id),
      parent
        ? { type: 'update', collection: 'parents', id: parent.id, data: { studentIds: [...parent.studentIds, id] } }
        : {
            type: 'set', collection: 'parents', id,
            data: { name: form.parent, phone: form.phone, email: '', relationship: '', address: form.address, notes: '', studentIds: [id] }
          }
    ]);
  };

  const askDelete = (student) => confirm({
    title: 'Öğrenciyi Sil',
    message: `${student.name} kalıcı olarak silinecek. Okuldan ayrılan öğrenciler için silmek yerine durumu "Pasif" yapmanız önerilir.`,
    action: () => batch([
      { type: 'delete', id: student.id }, seatOp(student.id, false), { type: 'delete', collection: 'careNotes', id: student.id }, { type: 'delete', collection: 'childCards', id: student.id },
      ...parents.filter((p) => p.studentIds.includes(student.id)).map((p) => ({
        type: 'update', collection: 'parents', id: p.id, data: { studentIds: p.studentIds.filter((x) => x !== student.id) }
      }))
    ])
  });

  const exportList = () => downloadCsv(
    `ogrenciler-${today()}`,
    ['Ad Soyad', 'Doğum Tarihi', 'Yaş', 'Sınıf', 'Veli', 'Telefon', 'Adres', 'Alerji / Özel Durum', 'Durum'],
    filtered.map((s) => [s.name, formatDate(s.birthDate), calculateAge(s.birthDate), s.className, s.parent, s.phone, s.address, s.allergies, s.status === 'active' ? 'Aktif' : 'Pasif'])
  );

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader title="Öğrenciler" description="Öğrenci kayıtlarını görüntüleyin ve yönetin">
        {editable && <>
        <Button variant="outline" icon={Download} onClick={exportList} disabled={!filtered.length}>Excel İndir</Button>
        <Button icon={Plus} onClick={() => open()} disabled={loading || parentsLoading}>Yeni Öğrenci</Button>
        </>}
      </PageHeader>

      <StatTiles items={[
        { label: 'Toplam Kayıt', value: students.length, tone: 'blue', icon: GraduationCap },
        { label: 'Aktif Öğrenci', value: active.length, tone: 'green', icon: UserCheck },
        { label: 'Sınıf Sayısı', value: classes.length, tone: 'purple', icon: School },
        { label: 'Ortalama Yaş', value: averageAge, tone: 'orange', icon: Cake }
      ]} />

      <Card>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Input aria-label="Ara" placeholder="Öğrenci, veli veya telefon ara..." value={search} onChange={(e) => setSearch(e.target.value)} icon={Search} />
          <Select placeholder="Tüm sınıflar" value={classFilter} onChange={(e) => setClassFilter(e.target.value)} options={classes} />
          <Select placeholder="Tüm durumlar" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} options={STATUS} />
        </div>
      </Card>

      <DataState loading={loading} error={error} empty={!filtered.length}
        emptyText={students.length ? 'Filtrelere uyan öğrenci yok.' : 'Henüz öğrenci yok. "Yeni Öğrenci" ile ilk kaydı ekleyin.'}>
        <Table columns={['Öğrenci', 'Sınıf', 'Yaş', 'Veli', 'Telefon', 'Durum', 'İşlemler']}>
          {filtered.map((s) => (
            <tr key={s.id} className="border-b border-gray-100 hover:bg-gray-50">
              <td className="py-3 px-4">
                <div className="flex items-center gap-3 font-medium text-gray-800">
                  <Avatar name={s.name} /> {s.name}
                  {s.allergies && <AlertTriangle size={16} className="text-red-600 shrink-0" aria-label={`Alerji / özel durum: ${s.allergies}`} />}
                </div>
              </td>
              <td className="py-3 px-4 text-gray-600">{s.className}</td>
              <td className="py-3 px-4 text-gray-600">{calculateAge(s.birthDate)}</td>
              <td className="py-3 px-4 text-gray-600">{s.parent}</td>
              <td className="py-3 px-4 text-gray-600 whitespace-nowrap">{s.phone}</td>
              <td className="py-3 px-4"><Badge tone={s.status === 'active' ? 'green' : 'gray'}>{s.status === 'active' ? 'Aktif' : 'Pasif'}</Badge></td>
              <td className="py-3 px-4">
                <div className="flex justify-end">
                  <IconButton icon={Eye} label="Görüntüle" onClick={() => setViewing(s)} className="text-blue-600 hover:bg-blue-50" />
                  {editable && <><IconButton icon={Edit2} label="Düzenle" onClick={() => open(s)} className="text-primary-600 hover:bg-primary-50" />
                  <IconButton icon={Trash2} label="Sil" onClick={() => askDelete(s)} className="text-red-600 hover:bg-red-50" /></>}
                </div>
              </td>
            </tr>
          ))}
        </Table>
      </DataState>

      <FormModal isOpen={!!editing} onClose={() => setEditing(null)} onSubmit={save} title={editing?.id ? 'Öğrenci Düzenle' : 'Yeni Öğrenci'}>
        {!classes.length && <p className="p-3 bg-yellow-50 text-yellow-800 rounded-lg text-sm">Önce Kurum Ayarları bölümünden sınıf ekleyin.</p>}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input label="Ad Soyad" {...field('name')} required />
          <Input label="Doğum Tarihi" type="date" max={today()} {...field('birthDate')} required />
          <Select label="Sınıf" options={classes} {...field('className')} required />
          <Select label="Durum" options={STATUS} {...field('status')} />
          <Input label="Veli Adı Soyadı" {...field('parent')} required />
          <Input label="Veli Telefonu" type="tel" placeholder="0532 111 2233" {...field('phone')} required />
        </div>
        <Input label="Adres" {...field('address')} />
        <Input label="Alerjiler / Özel Durumlar" placeholder="Örn: Fıstık alerjisi, astım" {...field('allergies')} />
        <Input label="Notlar" {...field('notes')} />
        {editing && !editing.id && <p className="text-sm text-gray-500">Veli kaydı otomatik oluşturulur. Aynı telefonla kayıtlı veli varsa öğrenci ona bağlanır.</p>}
      </FormModal>

      <Modal isOpen={!!viewing} onClose={() => setViewing(null)} title={viewing?.name} size="sm">
        {viewing && (
          <dl className="space-y-3">
            {[
              ['Doğum tarihi', `${formatDate(viewing.birthDate, 'long')} (${calculateAge(viewing.birthDate)} yaş)`],
              ['Sınıf', viewing.className], ['Veli', viewing.parent], ['Telefon', viewing.phone],
              ['Adres', viewing.address], ['Alerji / özel durum', viewing.allergies], ['Notlar', viewing.notes]
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-sm text-gray-500">{label}</dt>
                <dd className="font-medium text-gray-800">{value || '-'}</dd>
              </div>
            ))}
          </dl>
        )}
      </Modal>
      {dialog}
    </div>
  );
};

export default StudentManagement;

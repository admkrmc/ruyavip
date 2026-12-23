import React, { useState } from 'react';
import { Search, Plus, Edit2, Trash2, Download, Clock, CheckCircle, AlertCircle, Send, CalendarPlus, Undo2, Wallet } from 'lucide-react';
import { Card } from './ui/Card';
import { Button } from './ui/Button';
import { Input, Select } from './ui/Input';
import { FormModal } from './ui/FormModal';
import { Badge, DataState, IconButton, PageHeader, StatTiles, Table } from './ui/Page';
import { useAuth } from '../contexts/AuthContext';
import { useFirestore } from '../hooks/useFirestore';
import { useForm } from '../hooks/useForm';
import { useDialog } from '../hooks/useDialog';
import { validationSchemas, validators } from '../utils/validation';
import { formatDate } from '../utils/dateHelpers';
import { byName, downloadCsv, matches, money, openWhatsApp, paymentStatus, sumAmount, today, toOptions } from '../utils/helpers';

const STATUS = {
  paid: ['Ödendi', 'green'], pending: ['Bekliyor', 'yellow'], overdue: ['Gecikmiş', 'red'], scheduled: ['Planlandı', 'blue']
};
const METHODS = toOptions(['Nakit', 'Havale/EFT', 'Kredi Kartı']);
const periodLabel = (period) => new Date(`${period}-01T12:00`).toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' });
const emptyPayment = () => ({ studentId: '', amount: '', period: today().slice(0, 7), dueDate: '', notes: '' });

const bulkSchema = { amount: validationSchemas.payment.amount, period: validationSchemas.payment.period, dueDate: validationSchemas.payment.dueDate };
const paidSchema = { paidDate: [validators.required('Ödeme tarihi zorunludur')], method: [validators.required('Ödeme yöntemi seçin')] };

const PaymentManagement = () => {
  const { currentInstitution, canEdit } = useAuth();
  const editable = canEdit('payments');
  const [year, setYear] = useState(today().slice(0, 4));
  const { data: payments, loading, error, add, update, remove, batch, newId, getAll } =
    useFirestore('payments', { where: [['period', '>=', `${year}-01`], ['period', '<=', `${year}-12`]] });
  const { data: students } = useFirestore('students');
  const payment = useForm(emptyPayment(), validationSchemas.payment);
  const bulk = useForm(emptyPayment(), bulkSchema);
  const paid = useForm({ paidDate: '', method: '' }, paidSchema);
  const { confirm, notify, dialog } = useDialog();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [periodFilter, setPeriodFilter] = useState('');
  const [editing, setEditing] = useState(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [paying, setPaying] = useState(null);

  const activeStudents = students.filter((s) => s.status === 'active').sort(byName);
  const rows = payments
    .map((p) => {
      const student = students.find((s) => s.id === p.studentId);
      return { ...p, status: paymentStatus(p), studentName: student?.name || p.studentName, parentName: student?.parent || p.parentName, phone: student?.phone };
    })
    .filter((p) => matches(search, p.studentName, p.parentName) && (!statusFilter || p.status === statusFilter) && (!periodFilter || p.period === periodFilter))
    .sort((a, b) => b.period.localeCompare(a.period) || a.studentName.localeCompare(b.studentName, 'tr'));
  const total = (status) => sumAmount(rows.filter((p) => !status || p.status === status));

  const currentYear = Number(today().slice(0, 4));
  const years = Array.from({ length: 5 }, (_, i) => String(currentYear + 1 - i));

  const open = (p) => { payment.reset({ ...emptyPayment(), ...p }); setEditing(p || {}); };
  const save = () => {
    if (!payment.validate()) return false;
    const { studentId, period, dueDate, notes } = payment.form;
    const student = students.find((s) => s.id === studentId);
    const data = {
      studentId, period, dueDate, notes, amount: Number(payment.form.amount),
      studentName: student?.name || editing.studentName, parentName: student?.parent || editing.parentName
    };
    return editing.id ? update(editing.id, data) : add({ ...data, paid: false, paidDate: '', method: '' });
  };

  const createBulk = async () => {
    if (!bulk.validate()) return false;
    const { period, dueDate, notes } = bulk.form;
    // Seçilen dönem ekrandaki yıldan farklı olabilir; kayıtlı olanlar veritabanından okunur.
    const existing = new Set((await getAll({ where: [['period', '==', period]] })).map((p) => p.studentId));
    const missing = activeStudents.filter((s) => !existing.has(s.id));
    await batch(missing.map((s) => ({
      type: 'set', id: newId(),
      data: { studentId: s.id, studentName: s.name, parentName: s.parent, amount: Number(bulk.form.amount), period, dueDate, notes, paid: false, paidDate: '', method: '' }
    })));
    setYear(period.slice(0, 4));
    const skipped = activeStudents.length - missing.length;
    notify('Aidatlar oluşturuldu', `${missing.length} öğrenci için ${periodLabel(period)} kaydı eklendi.${skipped ? ` Bu dönemde kaydı bulunan ${skipped} öğrenci atlandı.` : ''}`);
  };

  const remind = (p) => {
    const due = formatDate(p.dueDate);
    const text = p.status === 'overdue'
      ? `vadesi ${due} tarihinde dolan ${money(p.amount)} tutarındaki ${periodLabel(p.period)} ödemenizi hatırlatmak isteriz.`
      : `${periodLabel(p.period)} dönemine ait ${money(p.amount)} tutarındaki ödemenizin son tarihi ${due}.`;
    openWhatsApp(p.phone, `Sayın ${p.parentName}, ${p.studentName} için ${text}\n${currentInstitution.name}`);
  };

  const exportList = () => downloadCsv(
    `odemeler-${year}`, ['Dönem', 'Öğrenci', 'Veli', 'Tutar', 'Vade', 'Durum', 'Ödeme Tarihi', 'Yöntem', 'Not'],
    rows.map((p) => [periodLabel(p.period), p.studentName, p.parentName, String(p.amount).replace('.', ','), formatDate(p.dueDate), STATUS[p.status][0], p.paidDate && formatDate(p.paidDate), p.method, p.notes])
  );

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader title="Ödeme Takibi" description="Aidat ve diğer ödemeler">
        {editable && <>
        <Button variant="outline" icon={Download} onClick={exportList} disabled={!rows.length}>Excel İndir</Button>
        <Button variant="outline" icon={CalendarPlus} disabled={!activeStudents.length} onClick={() => { bulk.reset(emptyPayment()); setBulkOpen(true); }}>Toplu Aidat</Button>
        <Button icon={Plus} onClick={() => open()}>Yeni Ödeme</Button>
        </>}
      </PageHeader>

      <StatTiles items={[
        { label: 'Toplam', value: money(total()), tone: 'purple', icon: Wallet },
        { label: 'Tahsil Edilen', value: money(total('paid')), tone: 'green', icon: CheckCircle },
        { label: 'Bekleyen', value: money(total('pending')), tone: 'yellow', icon: Clock },
        { label: 'Gecikmiş', value: money(total('overdue')), tone: 'red', icon: AlertCircle }
      ]} />

      <Card>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Input aria-label="Ara" placeholder="Öğrenci veya veli ara..." value={search} onChange={(e) => setSearch(e.target.value)} icon={Search} />
          <Select placeholder="Yıl" value={year} onChange={(e) => { if (e.target.value) { setYear(e.target.value); setPeriodFilter(''); } }} options={toOptions(years)} />
          <Select placeholder="Tüm dönemler" value={periodFilter} onChange={(e) => setPeriodFilter(e.target.value)}
            options={Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`).map((p) => ({ value: p, label: periodLabel(p) }))} />
          <Select placeholder="Tüm durumlar" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}
            options={Object.entries(STATUS).map(([value, [label]]) => ({ value, label }))} />
        </div>
      </Card>

      <DataState loading={loading} error={error} empty={!rows.length} emptyText={payments.length ? 'Filtrelere uyan ödeme yok.' : `${year} yılı için ödeme kaydı yok.`}>
        <Table columns={['Öğrenci', 'Veli', 'Dönem', 'Tutar', 'Vade', 'Durum', 'İşlemler']}>
          {rows.map((p) => (
            <tr key={p.id} className="border-b border-gray-100 hover:bg-gray-50">
              <td className="py-3 px-4 font-medium text-gray-800">{p.studentName}</td>
              <td className="py-3 px-4 text-gray-600">{p.parentName}</td>
              <td className="py-3 px-4 text-gray-600 whitespace-nowrap">{periodLabel(p.period)}</td>
              <td className="py-3 px-4 font-semibold text-gray-800">{money(p.amount)}</td>
              <td className="py-3 px-4 text-gray-600">{formatDate(p.dueDate)}</td>
              <td className="py-3 px-4">
                <Badge tone={STATUS[p.status][1]}>{STATUS[p.status][0]}</Badge>
                {p.paid && <p className="text-xs text-gray-500 mt-1 whitespace-nowrap">{formatDate(p.paidDate)} • {p.method}</p>}
              </td>
              <td className="py-3 px-4">
                {editable && <div className="flex justify-end">
                  {p.paid ? (
                    <IconButton icon={Undo2} label="Ödemeyi geri al" onClick={() => confirm({
                      type: 'warning', title: 'Ödemeyi Geri Al', confirmText: 'Geri Al',
                      message: `${p.studentName} – ${periodLabel(p.period)} kaydı yeniden "ödenmedi" olacak.`,
                      action: () => update(p.id, { paid: false, paidDate: '', method: '' })
                    })} />
                  ) : (
                    <>
                      <IconButton icon={CheckCircle} label="Ödendi işaretle" className="text-green-600 hover:bg-green-50" onClick={() => { paid.reset({ paidDate: today(), method: '' }); setPaying(p); }} />
                      <IconButton icon={Send} label="WhatsApp ile hatırlat" className="text-blue-600 hover:bg-blue-50" onClick={() => remind(p)} />
                    </>
                  )}
                  <IconButton icon={Edit2} label="Düzenle" className="text-primary-600 hover:bg-primary-50" onClick={() => open(p)} />
                  <IconButton icon={Trash2} label="Sil" className="text-red-600 hover:bg-red-50" onClick={() => confirm({
                    title: 'Ödeme Kaydını Sil', message: `${p.studentName} – ${periodLabel(p.period)} kaydı kalıcı olarak silinecek.`, action: () => remove(p.id)
                  })} />
                </div>}
              </td>
            </tr>
          ))}
        </Table>
      </DataState>

      <FormModal isOpen={!!editing} onClose={() => setEditing(null)} onSubmit={save} title={editing?.id ? 'Ödeme Düzenle' : 'Yeni Ödeme'} size="md">
        <Select label="Öğrenci" {...payment.field('studentId')} required
          options={[
            ...(editing?.id && !activeStudents.some((s) => s.id === editing.studentId) ? [{ value: editing.studentId, label: editing.studentName }] : []),
            ...activeStudents.map((s) => ({ value: s.id, label: `${s.name} (${s.className})` }))
          ]} />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Input label="Tutar (₺)" type="number" min="1" step="0.01" {...payment.field('amount')} required />
          <Input label="Dönem" type="month" {...payment.field('period')} required />
          <Input label="Vade Tarihi" type="date" {...payment.field('dueDate')} required />
        </div>
        <Input label="Not" {...payment.field('notes')} />
      </FormModal>

      <FormModal isOpen={bulkOpen} onClose={() => setBulkOpen(false)} onSubmit={createBulk} title="Toplu Aidat Oluştur" submitText="Oluştur" size="md">
        <p className="p-3 bg-blue-50 text-blue-800 rounded-lg text-sm">{activeStudents.length} aktif öğrenci için kayıt oluşturulur. Seçilen dönemde kaydı bulunan öğrenciler atlanır.</p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Input label="Tutar (₺)" type="number" min="1" step="0.01" {...bulk.field('amount')} required />
          <Input label="Dönem" type="month" {...bulk.field('period')} required />
          <Input label="Vade Tarihi" type="date" {...bulk.field('dueDate')} required />
        </div>
        <Input label="Not" {...bulk.field('notes')} />
      </FormModal>

      <FormModal isOpen={!!paying} onClose={() => setPaying(null)} title="Ödeme Alındı" size="sm" submitText="Ödendi İşaretle"
        onSubmit={() => (paid.validate() ? update(paying.id, { paid: true, ...paid.form }) : false)}>
        {paying && <p className="text-gray-700">{paying.studentName} – {periodLabel(paying.period)}: <strong>{money(paying.amount)}</strong></p>}
        <Input label="Ödeme Tarihi" type="date" max={today()} {...paid.field('paidDate')} required />
        <Select label="Yöntem" options={METHODS} {...paid.field('method')} required />
      </FormModal>
      {dialog}
    </div>
  );
};

export default PaymentManagement;

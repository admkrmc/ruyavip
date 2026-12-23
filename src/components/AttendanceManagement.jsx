import React, { useState } from 'react';
import { Search, Download, CheckCircle, XCircle, HelpCircle, TrendingUp, LogOut, Undo2, ChevronLeft, ChevronRight } from 'lucide-react';
import { Card } from './ui/Card';
import { Button } from './ui/Button';
import { Input, Select } from './ui/Input';
import { Avatar, Badge, DataState, IconButton, PageHeader, StatTiles, Table } from './ui/Page';
import { useAuth } from '../contexts/AuthContext';
import { useFirestore } from '../hooks/useFirestore';
import { useDialog } from '../hooks/useDialog';
import { addDays, formatDate, formatDateInput } from '../utils/dateHelpers';
import { byName, downloadCsv, matches, nowTime, today, toOptions } from '../utils/helpers';

const STATUS = {
  present: ['Mevcut', 'green', 'bg-green-600 text-white border-green-600'],
  late: ['Geç', 'yellow', 'bg-yellow-500 text-white border-yellow-500'],
  absent: ['Devamsız', 'red', 'bg-red-600 text-white border-red-600']
};

const NoteInput = ({ initial, onSave, label }) => {
  const [value, setValue] = useState(initial);
  return (
    <input
      aria-label={label} value={value} placeholder="Not" maxLength={200}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => value !== initial && onSave(value)}
      className="w-32 px-2 py-1 text-sm border border-gray-200 rounded focus:border-primary-500 outline-none"
    />
  );
};

const AttendanceManagement = () => {
  const { myClasses, allClasses, canEdit } = useAuth();
  const editable = canEdit('attendance');
  const [date, setDate] = useState(today);
  const { data: students, loading: studentsLoading, error: studentsError } = useFirestore('students');
  const { data: records, loading, error, set, update, remove, batch, getAll } = useFirestore('attendance', { where: [['date', '==', date]] });
  const { confirm, run, dialog } = useDialog();
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('');

  const isToday = date === today();
  const byStudent = new Map(records.map((r) => [r.studentId, r]));
  // Aktif öğrenciler + o gün kaydı olup sonradan ayrılanlar
  const rows = [
    ...students.filter((s) => s.status === 'active' || byStudent.has(s.id)),
    ...records.filter((r) => !students.some((s) => s.id === r.studentId)).map((r) => ({ id: r.studentId, name: r.studentName, className: r.className }))
  ]
    .filter((s) => matches(search, s.name, s.parent) && (!classFilter || s.className === classFilter))
    .sort(byName);

  const count = (status) => rows.filter((s) => byStudent.get(s.id)?.status === status).length;
  const unmarked = rows.filter((s) => !byStudent.has(s.id));
  const attended = count('present') + count('late');
  const marked = rows.length - unmarked.length;

  const recordId = (s) => `${date}_${s.id}`;
  const buildRecord = (s, status) => ({
    date, studentId: s.id, studentName: s.name, className: s.className, status,
    // Geçmiş güne girilen yoklamada şimdiki saat yanıltıcı olur
    checkInTime: status === 'absent' || !isToday ? '' : (byStudent.get(s.id)?.checkInTime || nowTime()),
    checkOutTime: status === 'absent' ? '' : (byStudent.get(s.id)?.checkOutTime || ''),
    notes: byStudent.get(s.id)?.notes || ''
  });

  const mark = (s, status) => {
    if (byStudent.get(s.id)?.status === status) return;
    run(() => set(recordId(s), buildRecord(s, status)));
  };

  const markAll = () => confirm({
    type: 'info', title: 'Kalanları Mevcut İşaretle', confirmText: 'İşaretle',
    message: `Yoklaması girilmemiş ${unmarked.length} öğrenci "Mevcut" olarak işaretlenecek.`,
    action: () => batch(unmarked.map((s) => ({ type: 'set', id: recordId(s), data: buildRecord(s, 'present') })))
  });

  const exportMonth = () => run(async () => {
    const month = date.slice(0, 7);
    const list = await getAll({ where: [['date', '>=', `${month}-01`], ['date', '<=', `${month}-31`]], orderBy: ['date', 'asc'] });
    downloadCsv(
      `yoklama-${month}`, ['Tarih', 'Öğrenci', 'Sınıf', 'Durum', 'Giriş', 'Çıkış', 'Not'],
      list.map((r) => [formatDate(r.date), r.studentName, r.className, STATUS[r.status][0], r.checkInTime, r.checkOutTime, r.notes])
    );
  });

  const shift = (days) => setDate(formatDateInput(addDays(date, days)));

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader title="Yoklama" description={formatDate(date, 'full')}>
        {editable && allClasses && <Button variant="outline" icon={Download} onClick={exportMonth}>Aylık Rapor</Button>}
        {editable && <Button icon={CheckCircle} onClick={markAll} disabled={loading || !unmarked.length}>Kalanlar Mevcut</Button>}
      </PageHeader>

      <StatTiles items={[
        { label: 'Gelen', value: attended, tone: 'green', icon: CheckCircle },
        { label: 'Devamsız', value: count('absent'), tone: 'red', icon: XCircle },
        { label: 'Girilmedi', value: unmarked.length, tone: 'orange', icon: HelpCircle },
        { label: 'Devam Oranı', value: marked ? `%${Math.round((attended / marked) * 100)}` : '-', tone: 'purple', icon: TrendingUp }
      ]} />

      <Card>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="flex items-center gap-1">
            <IconButton icon={ChevronLeft} label="Önceki gün" onClick={() => shift(-1)} />
            <Input aria-label="Tarih" type="date" max={today()} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
            {!isToday && <IconButton icon={ChevronRight} label="Sonraki gün" onClick={() => shift(1)} />}
          </div>
          <Select placeholder="Tüm sınıflar" value={classFilter} onChange={(e) => setClassFilter(e.target.value)} options={toOptions(myClasses)} />
          <Input aria-label="Ara" placeholder="Öğrenci veya veli ara..." value={search} onChange={(e) => setSearch(e.target.value)} icon={Search} />
        </div>
      </Card>

      <DataState loading={loading || studentsLoading} error={error || studentsError} empty={!rows.length} emptyText="Gösterilecek aktif öğrenci yok.">
        <Table columns={['Öğrenci', 'Sınıf', 'Yoklama', 'Giriş', 'Çıkış', 'Not', 'İşlemler']}>
          {rows.map((s) => {
            const r = byStudent.get(s.id);
            return (
              <tr key={s.id} className="border-b border-gray-100 hover:bg-gray-50">
                <td className="py-3 px-4"><div className="flex items-center gap-3 font-medium text-gray-800"><Avatar name={s.name} /> {s.name}</div></td>
                <td className="py-3 px-4 text-gray-600">{s.className}</td>
                <td className="py-3 px-4">
                  <div className="flex gap-1" role="group" aria-label={`${s.name} yoklama`}>
                    {Object.entries(STATUS).map(([key, [label, , activeClass]]) => (
                      <button key={key} type="button" disabled={!editable} aria-pressed={r?.status === key} onClick={() => mark(s, key)}
                        className={`px-3 py-1.5 border rounded-lg text-sm font-medium ${r?.status === key ? activeClass : 'border-gray-300 text-gray-600 hover:bg-gray-100'}`}>
                        {label}
                      </button>
                    ))}
                  </div>
                </td>
                <td className="py-3 px-4 text-gray-600">{r?.checkInTime || '-'}</td>
                <td className="py-3 px-4 text-gray-600">{r?.checkOutTime || '-'}</td>
                <td className="py-3 px-4">{r && !editable ? r.notes : r && <NoteInput key={r.id + r.notes} label={`${s.name} notu`} initial={r.notes} onSave={(notes) => run(() => update(r.id, { notes }))} />}</td>
                <td className="py-3 px-4">
                  <div className="flex justify-end">
                    {editable && r && isToday && r.status !== 'absent' && !r.checkOutTime && (
                      <IconButton icon={LogOut} label="Çıkış yaptı" className="text-blue-600 hover:bg-blue-50" onClick={() => run(() => update(r.id, { checkOutTime: nowTime() }))} />
                    )}
                    {r ? editable && <IconButton icon={Undo2} label="Yoklamayı geri al" onClick={() => run(() => remove(r.id))} /> : <Badge>Girilmedi</Badge>}
                  </div>
                </td>
              </tr>
            );
          })}
        </Table>
      </DataState>
      {dialog}
    </div>
  );
};

export default AttendanceManagement;

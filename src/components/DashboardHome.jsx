import React from 'react';
import { GraduationCap, UserCheck, AlertCircle, Wallet, ArrowRight, CheckCircle, Circle } from 'lucide-react';
import { Card } from './ui/Card';
import { Badge, DataState, StatTiles, PageHeader } from './ui/Page';
import { useAuth } from '../contexts/AuthContext';
import { useFirestore } from '../hooks/useFirestore';
import { formatDate } from '../utils/dateHelpers';
import { useAllergySync } from '../hooks/useAllergySync';
import { money, paymentStatus, sumAmount, today } from '../utils/helpers';

const Section = ({ title, onOpen, children }) => (
  <Card>
    <div className="flex items-center justify-between mb-3">
      <h3 className="text-lg font-semibold text-gray-800">{title}</h3>
      <button onClick={onOpen} className="flex items-center gap-1 text-sm font-medium text-primary-600 hover:text-primary-700">Aç <ArrowRight size={14} /></button>
    </div>
    {children}
  </Card>
);

const DashboardHome = ({ onNavigate }) => {
  const { currentInstitution, canView, canEdit } = useAuth();
  const date = today();
  const studentsQuery = useFirestore('students');
  const attendanceQuery = useFirestore('attendance', { where: [['date', '==', date]] });
  const unpaidQuery = useFirestore('payments', { where: [['paid', '==', false]] });
  const collectedQuery = useFirestore('payments', { where: [['paidDate', '>=', `${date.slice(0, 7)}-01`], ['paidDate', '<=', `${date.slice(0, 7)}-31`]] });
  const announcementsQuery = useFirestore('announcements',
    canEdit('announcements') ? { orderBy: ['date', 'desc'], limit: 10 } : { where: [['status', '==', 'published']] });
  useAllergySync(studentsQuery.data, studentsQuery.loading);
  const queries = [studentsQuery, attendanceQuery, unpaidQuery, collectedQuery, announcementsQuery];

  const students = studentsQuery.data.filter((s) => s.status === 'active');
  const records = attendanceQuery.data;
  const arrived = records.filter((r) => r.status !== 'absent').length;
  const absent = records.filter((r) => r.status === 'absent');
  const unmarked = students.filter((s) => !records.some((r) => r.studentId === s.id)).length;
  const overdue = unpaidQuery.data.filter((p) => paymentStatus(p) === 'overdue').sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const announcements = announcementsQuery.data.filter((a) => a.status === 'published')
    .sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4);

  const steps = [
    ['Sınıfları ekleyin', currentInstitution.classes.length > 0, 'settings'],
    ['İlk öğrenciyi kaydedin', studentsQuery.data.length > 0, 'students'],
    ['Bugünün yoklamasını alın', records.length > 0, 'attendance']
  ];

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader title="Genel Bakış" description={formatDate(date, 'full')} />
      <DataState loading={queries.some((q) => q.loading)} error={queries.find((q) => q.error)?.error}>
        <StatTiles items={[
          canView('students') && { label: 'Aktif Öğrenci', value: students.length, tone: 'blue', icon: GraduationCap },
          canView('attendance') && { label: 'Bugün Gelen', value: arrived, tone: 'green', icon: UserCheck },
          canView('payments') && { label: 'Bu Ay Tahsilat', value: money(sumAmount(collectedQuery.data)), tone: 'purple', icon: Wallet },
          canView('payments') && { label: 'Gecikmiş Ödeme', value: money(sumAmount(overdue)), tone: 'red', icon: AlertCircle }
        ].filter(Boolean)} />

        {canEdit('settings') && canEdit('students') && studentsQuery.data.length === 0 && (
          <Card>
            <h3 className="text-lg font-semibold text-gray-800 mb-3">Başlarken</h3>
            {steps.map(([label, done, target]) => (
              <button key={label} onClick={() => onNavigate(target)} className="w-full flex items-center gap-3 p-3 rounded-lg hover:bg-gray-50 text-left">
                {done ? <CheckCircle className="text-green-600" /> : <Circle className="text-gray-400" />} {label}
              </button>
            ))}
          </Card>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {canView('attendance') && <Section title="Bugünkü yoklama" onOpen={() => onNavigate('attendance')}>
            <p className="text-sm text-gray-600 mb-2">{unmarked ? `${unmarked} öğrencinin yoklaması girilmedi.` : 'Tüm yoklamalar girildi.'}</p>
            <ul className="space-y-2">
              {absent.map((r) => (
                <li key={r.id} className="flex justify-between gap-2 text-gray-700">
                  <span>{r.studentName}{r.notes && <span className="text-sm text-gray-500"> • {r.notes}</span>}</span><Badge tone="red">Devamsız</Badge>
                </li>
              ))}
            </ul>
          </Section>}

          {canView('payments') && <Section title="Gecikmiş ödemeler" onOpen={() => onNavigate('payments')}>
            {!overdue.length && <p className="text-sm text-gray-600">Gecikmiş ödeme yok.</p>}
            <ul className="space-y-2">
              {overdue.slice(0, 5).map((p) => (
                <li key={p.id} className="flex justify-between gap-2 text-gray-700">
                  <span>{p.studentName} <span className="text-sm text-gray-500">• {formatDate(p.dueDate)}</span></span><strong>{money(p.amount)}</strong>
                </li>
              ))}
            </ul>
            {overdue.length > 5 && <p className="mt-2 text-sm text-gray-500">ve {overdue.length - 5} kayıt daha</p>}
          </Section>}

          {canView('announcements') && <Section title="Son duyurular" onOpen={() => onNavigate('announcements')}>
            {!announcements.length && <p className="text-sm text-gray-600">Yayında duyuru yok.</p>}
            <ul className="space-y-2">
              {announcements.map((a) => (
                <li key={a.id} className="text-gray-700">{a.title} <span className="text-sm text-gray-500">• {formatDate(a.date)}</span></li>
              ))}
            </ul>
          </Section>}
        </div>
      </DataState>
    </div>
  );
};

export default DashboardHome;

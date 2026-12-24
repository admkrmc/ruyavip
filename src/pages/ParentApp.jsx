import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CreditCard, LogOut, MessageSquare, PenLine, Reply, Sun, UtensilsCrossed } from 'lucide-react';
import { BrandName } from '../components/ui/BrandName';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { FormModal } from '../components/ui/FormModal';
import { Input, Select, TextArea } from '../components/ui/Input';
import { Badge, DataState } from '../components/ui/Page';
import { MessageCard } from '../components/MessageCard';
import { useAuth } from '../contexts/AuthContext';
import { useDialog } from '../hooks/useDialog';
import { useLive, useLiveDoc } from '../hooks/useLive';
import { useParentMessages } from '../hooks/useMessages';
import { create, serverTime } from '../services/firestore';
import { addDays, formatDate, formatDateInput, getWeekStart } from '../utils/dateHelpers';
import { byName, money, paymentStatus, today, toOptions } from '../utils/helpers';
import { BODY_LIMIT, OWNER, TOPICS, URGENT, compose } from '../utils/messaging';
import { MOODS, reportSummary } from '../utils/reports';
import logo from '../assets/logo.svg';

const ATTENDANCE = { present: ['Okulda', 'green'], late: ['Geç geldi', 'yellow'], absent: ['Gelmedi', 'red'] };
const PAYMENT = { paid: ['Ödendi', 'green'], pending: ['Bekliyor', 'yellow'], overdue: ['Gecikmiş', 'red'], scheduled: ['Planlandı', 'blue'] };
const MENU_MEALS = { breakfast: 'Kahvaltı', lunch: 'Öğle', snack: 'Ara öğün' };
const URGENT_LIMIT = 400;
const fail = (userMessage) => { throw Object.assign(new Error('form'), { userMessage }); };

const Today = ({ base, child, open, onUrgent }) => {
  const days = Array.from({ length: 7 }, (_, i) => formatDateInput(addDays(new Date(), -i)));
  const where = [['studentId', '==', child.id], ['date', 'in', days]];
  const attendance = useLive(open.attendance ? `${base}/attendance` : null, { where });
  const reports = useLive(open.dailyReports ? `${base}/dailyReports` : null, { where });
  const shown = days.filter((d, i) => i === 0 || attendance.data.some((r) => r.date === d) || reports.data.some((r) => r.date === d));
  return (
    <div className="space-y-4">
      <Card className="!p-4">
        <h2 className="font-semibold text-gray-800">Okula hızlı bildir</h2>
        <p className="mb-3 text-sm text-gray-500">Kurucu, müdür ve sınıf öğretmenine aynı anda gider.</p>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {Object.entries(URGENT).map(([id, { label }]) => <Button key={id} size="sm" variant="secondary" onClick={() => onUrgent(id)}>{label}</Button>)}
        </div>
      </Card>
      {(open.attendance || open.dailyReports) && (
        <DataState loading={attendance.loading || reports.loading} error={attendance.error || reports.error}>
          {shown.map((day) => {
            const a = attendance.data.find((r) => r.date === day);
            const r = reports.data.find((x) => x.date === day);
            return (
              <Card key={day} className="!p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-semibold text-gray-800">{day === today() ? 'Bugün' : formatDate(day, 'full')}</h2>
                  {a && <Badge tone={ATTENDANCE[a.status][1]}>{ATTENDANCE[a.status][0]}</Badge>}
                </div>
                {a && (a.checkInTime || a.checkOutTime || a.notes) && <p className="text-sm text-gray-600">{[a.checkInTime && `Geliş ${a.checkInTime}`, a.checkOutTime && `Çıkış ${a.checkOutTime}`, a.notes].filter(Boolean).join(' • ')}</p>}
                {r && (
                  <>
                    <p className="text-gray-800 whitespace-pre-line break-words">{r.activities}</p>
                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-sm text-gray-600">
                      <li>Ruh hali: {MOODS[r.mood].join(' ')}</li>
                      {reportSummary(r).map((line) => <li key={line}>{line}</li>)}
                    </ul>
                  </>
                )}
                {!a && !r && <p className="text-sm text-gray-500">Bugün için henüz bilgi girilmedi.</p>}
              </Card>
            );
          })}
        </DataState>
      )}
    </div>
  );
};

const News = ({ base, child }) => {
  const { data, loading, error } = useLive(`${base}/announcements`, { where: [['status', '==', 'published'], ['targetAudience', 'array-contains-any', ['Tüm Veliler', child.className]]] });
  return (
    <DataState loading={loading} error={error} empty={!data.length} emptyText="Henüz duyuru yok.">
      <div className="space-y-4">
        {[...data].sort((a, b) => b.date.localeCompare(a.date)).map((a) => (
          <Card key={a.id} className="!p-4 space-y-2">
            <div className="flex flex-wrap items-center gap-2"><h2 className="font-semibold text-gray-800">{a.title}</h2>{a.priority === 'urgent' && <Badge tone="red">Acil</Badge>}</div>
            <p className="text-sm text-gray-500">{formatDate(a.date, 'long')}</p>
            <p className="text-gray-700 whitespace-pre-line break-words">{a.content}</p>
          </Card>
        ))}
      </div>
    </DataState>
  );
};

const Menu = ({ base }) => {
  const days = [0, 1, 2, 3, 4].map((i) => formatDateInput(addDays(getWeekStart(), i)));
  const { data, loading, error } = useLive(`${base}/foodMenus`, { where: [['date', '>=', days[0]], ['date', '<=', days[4]]] });
  const filled = days.map((d) => data.find((m) => m.date === d)).filter((m) => m && Object.keys(MENU_MEALS).some((k) => m[k]));
  return (
    <DataState loading={loading} error={error} empty={!filled.length} emptyText="Bu haftanın menüsü henüz girilmedi.">
      <div className="space-y-4">
        {filled.map((m) => (
          <Card key={m.date} className="!p-4">
            <h2 className="mb-2 font-semibold text-gray-800">{formatDate(m.date, 'full')}</h2>
            {Object.entries(MENU_MEALS).filter(([k]) => m[k]).map(([k, label]) => (
              <p key={k} className="text-sm text-gray-700"><strong>{label}:</strong> {m[k].items.join(', ')}{m[k].allergens?.length > 0 && <span className="text-red-700"> (Alerjen: {m[k].allergens.join(', ')})</span>}</p>
            ))}
          </Card>
        ))}
      </div>
    </DataState>
  );
};

const Payments = ({ base, child }) => {
  const { data, loading, error } = useLive(`${base}/payments`, { where: [['studentId', '==', child.id]] });
  return (
    <DataState loading={loading} error={error} empty={!data.length} emptyText="Ödeme kaydı yok.">
      <div className="space-y-3">
        {[...data].sort((a, b) => b.period.localeCompare(a.period)).map((p) => {
          const [label, tone] = PAYMENT[paymentStatus(p)];
          return (
            <Card key={p.id} className="!p-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-medium text-gray-800">{new Date(`${p.period}-01T12:00`).toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' })}</p>
                <p className="text-sm text-gray-500">{p.paid ? `Ödeme: ${formatDate(p.paidDate)}` : `Son gün: ${formatDate(p.dueDate)}`}{p.notes && ` • ${p.notes}`}</p>
              </div>
              <div className="flex items-center gap-3"><strong>{money(p.amount)}</strong><Badge tone={tone}>{label}</Badge></div>
            </Card>
          );
        })}
      </div>
    </DataState>
  );
};

const Messages = ({ institutionId, uid, childIds, canWrite, onWrite }) => {
  const [months, setMonths] = useState(2);
  const { messages, loading, error } = useParentMessages(institutionId, uid, childIds, months);
  return (
    <div className="space-y-4">
      {canWrite ? <Button icon={PenLine} onClick={() => onWrite(null)} className="w-full sm:w-auto">Okula Mesaj Yaz</Button>
        : <p className="p-3 bg-blue-50 text-blue-800 rounded-lg text-sm">Mesaj yazma kapalı. “Bugün” sayfasındaki hazır bildirimleri kullanabilirsiniz.</p>}
      <DataState loading={loading} error={error} empty={!messages.length} emptyText="Henüz mesaj yok.">
        <div className="space-y-4">
          {messages.map((m) => (
            <MessageCard key={m.id} message={m}>
              {canWrite && m.fromUid !== uid && <Button size="sm" variant="outline" icon={Reply} onClick={() => onWrite(m)}>Yanıtla</Button>}
            </MessageCard>
          ))}
        </div>
      </DataState>
      {months < 12 && <Button variant="ghost" className="mx-auto" onClick={() => setMonths(Math.min(months + 3, 12))}>Daha eski mesajlar</Button>}
    </div>
  );
};

const UrgentModal = ({ type, child, onClose, onSend }) => {
  const { label, ask, required } = URGENT[type];
  const [detail, setDetail] = useState('');
  const [tomorrow, setTomorrow] = useState('');
  const send = () => {
    if (required && !detail.trim()) fail('Bu bilgiyi yazmanız gerekiyor.');
    return onSend({ body: detail.trim() || label, urgent: type, forDay: tomorrow ? formatDateInput(addDays(new Date(), 1)) : today() });
  };
  return (
    <FormModal isOpen onClose={onClose} onSubmit={send} title={`${child.name}: ${label}`} submitText="Hemen Bildir" size="md">
      <Select label="Ne zaman" placeholder="Bugün" options={toOptions(['Yarın'])} value={tomorrow} onChange={(e) => setTomorrow(e.target.value)} />
      <Input label={ask} maxLength={URGENT_LIMIT} value={detail} onChange={(e) => setDetail(e.target.value)} required={required} />
      <p className="p-3 bg-yellow-50 text-yellow-900 rounded-lg text-sm">Okul bildirimi görünce “Mesajlar” sayfasında “Okul gördü” yazar. Bir saatten az kaldıysa okulu ayrıca telefonla arayın.</p>
    </FormModal>
  );
};

const WriteModal = ({ replyTo, onClose, onSend }) => {
  const [topic, setTopic] = useState(replyTo ? 'other' : '');
  const [confidential, setConfidential] = useState(false);
  const [body, setBody] = useState('');
  const send = () => {
    if (!topic) fail('Mesajınızın türünü seçin.');
    if (!body.trim()) fail('Mesajınızı yazın.');
    if (body.length > BODY_LIMIT) fail(`Mesaj en fazla ${BODY_LIMIT} karakter olabilir.`);
    return onSend({ body, type: topic, confidential, quote: replyTo?.body });
  };
  return (
    <FormModal isOpen onClose={onClose} onSubmit={send} title={replyTo ? 'Yanıtla' : 'Okula Mesaj'} submitText="Gönder">
      <Select label="Türü" options={Object.entries(TOPICS).map(([value, label]) => ({ value, label }))} value={topic} required
        onChange={(e) => { setTopic(e.target.value); setConfidential(e.target.value === 'complaint'); }} />
      <TextArea label="Mesaj" rows={6} value={body} onChange={(e) => setBody(e.target.value)} required />
      <label className="flex items-start gap-2 text-sm text-gray-700">
        <input type="checkbox" checked={confidential} onChange={(e) => setConfidential(e.target.checked)} className="mt-0.5 w-4 h-4 accent-primary-600" />
        <span>İsmim gizli kalsın. Adınızı yalnızca okul yönetimi görür; ilgili kişiye sizin ve çocuğunuzun adı olmadan iletilir.</span>
      </label>
      <p className="text-sm text-gray-500">Mesajınız okul yönetimine gider, ilgili kişiye yönetim iletir. Gönderilen mesaj değiştirilemez ve silinemez.</p>
    </FormModal>
  );
};

const TABS = [
  { id: 'today', label: 'Bugün', icon: Sun }, { id: 'announcements', label: 'Duyurular', icon: Bell, page: News },
  { id: 'foodMenus', label: 'Menü', icon: UtensilsCrossed, page: Menu }, { id: 'messages', label: 'Mesajlar', icon: MessageSquare },
  { id: 'payments', label: 'Ödemeler', icon: CreditCard, page: Payments }
];

/** support: firmanın destek görünümü; mesajlar gösterilmez */
export const School = ({ institutionId, uid, support = false }) => {
  const base = `institutions/${institutionId}`;
  const { notify, dialog } = useDialog();
  const guardian = useLiveDoc(`${base}/guardians`, uid);
  const ids = guardian.data?.children || [];
  const config = useLiveDoc(guardian.data ? `${base}/portal` : null, 'config');
  const cards = useLive(ids.length ? `${base}/childCards` : null, { where: [['studentId', 'in', ids]] });
  const [childId, setChildId] = useState(null);
  const [tab, setTab] = useState('today');
  const [modal, setModal] = useState(null);

  if (guardian.loading || config.loading || cards.loading) return <DataState loading />;
  if (guardian.error || config.error || cards.error) return <DataState error={guardian.error || config.error || cards.error} />;
  if (!guardian.data) return <DataState empty emptyText="Bu okuldaki veli girişiniz kapatılmış. Sorunuz varsa okulu arayın." />;
  const children = [...cards.data].sort(byName);
  const child = children.find((c) => c.id === childId) || children[0];
  if (!child) return <DataState empty emptyText="Size bağlı aktif bir çocuk kaydı yok. Okulla görüşün." />;

  const { open, inbox } = config.data;
  const tabs = TABS.filter((t) => !(support && t.id === 'messages')).filter((t) => ['today', 'messages'].includes(t.id) || open[t.id]);
  const active = tabs.find((t) => t.id === tab) || tabs[0];
  const Page = active.page;
  const canWrite = guardian.data.canMessage && !!open.messages;

  const send = async (fields) => {
    const holder = fields.urgent ? '' : fields.confidential || fields.type === 'complaint' ? OWNER : inbox || OWNER;
    await create(`${base}/messages`, compose({
      side: 'parent', me: { uid, name: guardian.data.name, label: guardian.data.relation }, holder, day: today(), now: serverTime(),
      to: { target: 'office', studentId: child.id, studentName: child.name, className: child.className }, ...fields
    }));
    setTab('messages');
    notify('Gönderildi', fields.urgent ? 'Kurucu, müdür ve sınıf öğretmenine iletildi.' : 'Okul yönetimine iletildi.');
  };

  return (
    <>
      <p className="text-gray-600">{config.data.name}</p>
      {children.length > 1
        ? <div className="flex flex-wrap gap-2 my-3">{children.map((c) => <button key={c.id} aria-pressed={c.id === child.id} onClick={() => setChildId(c.id)} className={`px-4 py-2 rounded-full text-sm font-medium ${c.id === child.id ? 'bg-primary-700 text-white' : 'bg-white border border-gray-300 text-gray-700'}`}>{c.name}</button>)}</div>
        : <h1 className="mb-3 text-2xl font-bold text-gray-800">{child.name} <span className="text-base font-normal text-gray-500">{child.className}</span></h1>}
      <nav className="flex gap-1 mb-4 overflow-x-auto bg-white rounded-xl shadow-md p-1">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button key={id} onClick={() => setTab(id)} aria-current={active.id === id ? 'page' : undefined}
            className={`flex-1 min-w-[68px] flex flex-col items-center gap-1 py-2 rounded-lg text-xs font-medium ${active.id === id ? 'bg-primary-700 text-white' : 'text-gray-600 hover:bg-gray-100'}`}>
            <Icon size={20} /> {label}
          </button>
        ))}
      </nav>
      {active.id === 'today' && <Today key={child.id} base={base} child={child} open={open} onUrgent={(type) => setModal({ urgent: type })} />}
      {active.id === 'messages' && <Messages institutionId={institutionId} uid={uid} childIds={ids} canWrite={canWrite} onWrite={(m) => setModal({ replyTo: m })} />}
      {Page && <Page key={child.id} base={base} child={child} />}
      {modal?.urgent && <UrgentModal type={modal.urgent} child={child} onClose={() => setModal(null)} onSend={send} />}
      {modal && !modal.urgent && <WriteModal replyTo={modal.replyTo} onClose={() => setModal(null)} onSend={send} />}
      {dialog}
    </>
  );
};

/** Veli ekranı. Veli kurumun üyesi değildir; yalnızca kendi çocuğunun kayıtlarını okur (firestore.rules). */
const ParentApp = () => {
  const { currentUser, userProfile, institutions, signOut } = useAuth();
  const schools = userProfile.guardianOf || [];
  const [index, setIndex] = useState(schools.length - 1);
  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-lg font-bold text-primary-800"><img src={logo} alt="" className="w-10 h-10" /><BrandName /></p>
          <div className="flex items-center gap-2 text-sm">
            {schools.length > 1 && <button onClick={() => setIndex((index + 1) % schools.length)} className="px-3 py-2 rounded-lg text-primary-700 hover:bg-primary-50">Diğer okul</button>}
            {institutions.length > 0 && <Link to="/dashboard" className="px-3 py-2 rounded-lg text-primary-700 hover:bg-primary-50">Kurum ekranı</Link>}
            <button onClick={signOut} className="flex items-center gap-1 px-3 py-2 rounded-lg text-red-600 hover:bg-red-50"><LogOut size={18} /> Çıkış Yap</button>
          </div>
        </div>
      </header>
      <main className="max-w-3xl mx-auto p-4"><School key={schools[index]} institutionId={schools[index]} uid={currentUser.uid} /></main>
    </div>
  );
};

export default ParentApp;

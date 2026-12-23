import React, { useState } from 'react';
import { Check, Eye, KeyRound, PenLine, Reply, Send, Undo2 } from 'lucide-react';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { FormModal } from './ui/FormModal';
import { Select, TextArea } from './ui/Input';
import { CheckboxGroup, DataState, PageHeader } from './ui/Page';
import { MessageCard } from './MessageCard';
import { useAuth } from '../contexts/AuthContext';
import { useDialog } from '../hooks/useDialog';
import { useFirestore } from '../hooks/useFirestore';
import { useMessages } from '../hooks/useMessages';
import { usePortal } from '../hooks/usePortal';
import { serverTime } from '../services/firestore';
import { ROLES } from '../utils/roles';
import { byName, today } from '../utils/helpers';
import {
  BODY_LIMIT, HIDDEN, OWNER, TOPICS, awaits, canDeliver, canReceiveHidden, compose, deliverPatch, forwardPatch, hiddenDelivery, isReceived, returnPatch, seenPatch, superiorOf
} from '../utils/messaging';

const jobOf = (m) => m.job || ROLES[m.role];
const fail = (userMessage) => { throw Object.assign(new Error('form'), { userMessage }); };
const sortedMembers = (members, filter) => Object.entries(members).map(([uid, m]) => ({ uid, ...m })).filter(filter).sort(byName);

/** Alıcı seçimi. value: { target, targetUid, studentId } */
const RecipientFields = ({ value, onChange, kinds, people }) => {
  const { isOwner } = useAuth();
  const { data: students } = useFirestore('students');
  const { data: guardians } = useFirestore('guardians', isOwner ? {} : null);
  const active = students.filter((s) => s.status === 'active').sort(byName);
  const parents = guardians.filter((g) => g.children.includes(value.studentId));
  const LABELS = { student: 'Bir çocuğun velisi', staff: 'Personel', office: isOwner ? 'Kimseye iletme, kapat' : 'Okul yönetimi' };
  const kind = value.target === 'guardian' ? 'student' : value.target;
  return (
    <div className="space-y-4">
      <Select label="Kime" options={kinds.map((k) => ({ value: k, label: LABELS[k] }))} value={kind} onChange={(e) => onChange({ target: e.target.value })} required />
      {kind === 'staff' && <Select label="Kişi" options={people.map((m) => ({ value: m.uid, label: `${m.name} (${jobOf(m)})` }))} value={value.targetUid || ''} onChange={(e) => onChange({ target: 'staff', targetUid: e.target.value })} required />}
      {kind === 'student' && (
        <>
          <Select label="Çocuk" options={active.map((s) => ({ value: s.id, label: `${s.name} (${s.className})` }))} value={value.studentId || ''} onChange={(e) => onChange({ target: 'student', studentId: e.target.value })} required />
          {isOwner && parents.length > 1 && <Select label="Hangi veli" placeholder="Hepsi" options={parents.map((g) => ({ value: g.id, label: `${g.name} (${g.relation})` }))} value={value.targetUid || ''}
            onChange={(e) => onChange(e.target.value ? { target: 'guardian', studentId: value.studentId, targetUid: e.target.value } : { target: 'student', studentId: value.studentId })} />}
          {isOwner && value.studentId && !parents.length && <p className="p-3 bg-yellow-50 text-yellow-900 rounded-lg text-sm">Bu çocuğun uygulamaya giren velisi yok. Mesajı kimse görmez; önce “Veliler” sayfasından giriş verin.</p>}
        </>
      )}
    </div>
  );
};

/** Seçimi kayda yazılacak alıcı bilgisine çevirir */
const useResolve = () => {
  const { currentInstitution: { members }, isOwner } = useAuth();
  const { data: students } = useFirestore('students');
  const { data: guardians } = useFirestore('guardians', isOwner ? {} : null);
  return (value) => {
    if (value.target === 'office') return { target: 'office' };
    if (value.target === 'staff') {
      if (!members[value.targetUid]) fail('Mesajın gideceği kişiyi seçin.');
      return { target: 'staff', targetUid: value.targetUid, targetName: members[value.targetUid].name };
    }
    if (value.target === 'guardian' && value.targetName) return value; // yanıt
    const student = students.find((s) => s.id === value.studentId);
    if (!student) fail(value.target ? 'Çocuğu seçin.' : 'Mesajın kime gideceğini seçin.');
    const child = { studentId: student.id, studentName: student.name, className: student.className };
    if (value.target !== 'guardian') return { target: 'student', ...child };
    return { target: 'guardian', targetUid: value.targetUid, targetName: guardians.find((g) => g.id === value.targetUid).name, ...child };
  };
};

const ComposeModal = ({ me, replyTo, onClose, onSend }) => {
  const { currentUser: { uid }, currentInstitution: { members }, isOwner, canView } = useAuth();
  const resolve = useResolve();
  const fixed = replyTo && (replyTo.side === 'parent'
    ? { target: 'guardian', targetUid: replyTo.fromUid, targetName: replyTo.fromName, studentId: replyTo.studentId, studentName: replyTo.studentName, className: replyTo.className }
    : replyTo.type === HIDDEN || !members[replyTo.fromUid] ? { target: 'office' } : { target: 'staff', targetUid: replyTo.fromUid });
  const [to, setTo] = useState(fixed || { target: '' });
  const [body, setBody] = useState('');
  const [topic, setTopic] = useState('');
  const [confidential, setConfidential] = useState(false);
  const inside = ['staff', 'office'].includes(to.target);
  const hide = !isOwner && !fixed && inside && confidential;
  const direct = canDeliver(members[uid], uid, 'staff') && !hide;
  const superior = superiorOf(members, uid);
  const kinds = ['student', 'staff', 'office'].filter((k) => (k === 'student' ? canView('students') : k !== 'office' || !isOwner));

  const send = async () => {
    const target = resolve(to);
    if (!body.trim()) fail('Mesajınızı yazın.');
    if (body.length > BODY_LIMIT) fail(`Mesaj en fazla ${BODY_LIMIT} karakter olabilir.`);
    await onSend(compose({
      side: 'staff', me, to: target, body, quote: replyTo?.body, type: inside ? topic : '', confidential: hide,
      holder: direct ? '' : hide ? OWNER : superior, day: today(), now: serverTime()
    }), direct);
  };

  return (
    <FormModal isOpen onClose={onClose} onSubmit={send} title={replyTo ? 'Yanıtla' : 'Yeni Mesaj'} submitText="Gönder">
      {fixed
        ? <p className="text-sm text-gray-600">Kime: <strong>{fixed.target === 'office' ? 'Okul yönetimi' : replyTo.fromName}</strong></p>
        : <RecipientFields value={to} onChange={setTo} kinds={kinds} people={sortedMembers(members, (m) => m.uid !== uid)} />}
      {!fixed && !isOwner && inside && (
        <>
          <Select label="Türü" placeholder="Belirtmek istemiyorum" options={Object.entries(TOPICS).map(([value, label]) => ({ value, label }))} value={topic}
            onChange={(e) => { setTopic(e.target.value); setConfidential(e.target.value === 'complaint'); }} />
          <label className="flex items-start gap-2 text-sm text-gray-700">
            <input type="checkbox" checked={confidential} onChange={(e) => setConfidential(e.target.checked)} className="mt-0.5 w-4 h-4 accent-primary-600" />
            <span>İsmim gizli kalsın. Mesaj doğrudan kurucuya gider, ilgili kişiye adınız olmadan iletilir.</span>
          </label>
        </>
      )}
      <TextArea label="Mesaj" rows={5} value={body} onChange={(e) => setBody(e.target.value)} required />
      <p className="text-sm text-gray-500">
        {direct ? 'Mesaj doğrudan ilgili kişiye gider.' : `Mesaj önce onay için ${hide || superior === OWNER ? 'kurucuya' : `${members[superior].name} kişisine`} gider.`} Gönderilen mesaj değiştirilemez ve silinemez{isOwner ? '.' : ', kurucu görebilir.'}
      </p>
    </FormModal>
  );
};

const DeliverModal = ({ message, onClose, onDeliver }) => {
  const { currentUser: { uid }, currentInstitution: { members }, canView } = useAuth();
  const resolve = useResolve();
  const [to, setTo] = useState(message.side === 'parent' || (message.target === 'office') ? { target: 'staff' }
    : { target: message.target, targetUid: message.targetUid, studentId: message.studentId });
  const [hidden, setHidden] = useState(message.confidential || message.type === 'complaint');
  const [body, setBody] = useState(message.body);
  const toStaff = to.target === 'staff';
  const hide = toStaff && hidden;
  const people = sortedMembers(members, (m) => m.uid !== uid && m.uid !== message.fromUid && (!hide || canReceiveHidden(message, m.uid, m)));
  const kinds = [...(message.side === 'staff' && !message.confidential && canView('students') ? ['student'] : []), 'staff', 'office'];

  const deliver = () => {
    const target = resolve(to);
    if (hide && !people.some((m) => m.uid === target.targetUid)) fail('Bu kişi asıl mesajı zaten görebiliyor, isim gizlenemez. Başka birini seçin.');
    if (hide && (!body.trim() || body.length > BODY_LIMIT)) fail(`Mesaj boş olamaz ve ${BODY_LIMIT} karakteri geçemez.`);
    return onDeliver(target, hide ? body : null);
  };

  return (
    <FormModal isOpen onClose={onClose} onSubmit={deliver} title="İlgili Kişiye Gönder" submitText="Gönder">
      <RecipientFields value={to} onChange={setTo} kinds={kinds} people={people} />
      {toStaff && (
        <fieldset>
          <legend className="block text-sm font-medium text-gray-700 mb-2">Gönderenin ismi</legend>
          <div className="flex flex-wrap gap-4">
            {[[false, 'Açık'], [true, 'Gizli']].map(([value, label]) => (
              <label key={label} className="flex items-center gap-2 text-sm">
                <input type="radio" name="hidden" checked={hidden === value} disabled={message.confidential} onChange={() => setHidden(value)} className="w-4 h-4 accent-primary-600" /> {label}
              </label>
            ))}
          </div>
          {message.confidential && <p className="mt-2 text-sm text-gray-600">Gönderen isminin gizlenmesini istedi, bu yüzden açık gönderilemez.</p>}
        </fieldset>
      )}
      {hide && (
        <>
          <p className="p-3 bg-yellow-50 text-yellow-900 rounded-lg text-sm">Gönderenin adı, çocuğun adı ve sınıfı iletilmez. Metnin içinde kim olduğunu belli eden bir bilgi varsa aşağıdan çıkarın. Asıl mesaj sizde değişmeden kalır.</p>
          <TextArea label="İletilecek metin" rows={5} value={body} onChange={(e) => setBody(e.target.value)} required />
        </>
      )}
    </FormModal>
  );
};

const ReturnModal = ({ onClose, onReturn }) => {
  const [note, setNote] = useState('');
  const submit = () => {
    if (!note.trim() || note.length > 500) fail('Nedenini yazın (en fazla 500 karakter).');
    return onReturn(note);
  };
  return (
    <FormModal isOpen onClose={onClose} onSubmit={submit} title="Geri Gönder" submitText="Geri Gönder" size="md">
      <TextArea label="Neden" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Mesajı yazan kişi bu açıklamayı görür" required />
    </FormModal>
  );
};

/** Kurucunun mesaj yetkileri: kim onaysız gönderir, müdür neleri görür, gelen mesajı kim yönlendirir */
const RightsModal = ({ onClose, onError }) => {
  const { currentInstitution: { members }, changeMember } = useAuth();
  const { portal, savePortal } = usePortal();
  const people = sortedMembers(members, (m) => m.role !== 'owner');
  const setRight = (m, changes) => changeMember(m.uid, { messaging: { ...m.messaging, ...changes } }).catch(onError);
  const toggleSees = (m, kind) => {
    const sees = m.messaging?.sees || [];
    setRight(m, { sees: sees.includes(kind) ? sees.filter((k) => k !== kind) : [...sees, kind] });
  };
  return (
    <FormModal isOpen onClose={onClose} onSubmit={() => {}} title="Mesaj Yetkileri" submitText="Tamam">
      <p className="text-sm text-gray-600">Değişiklikler hemen kaydedilir. Yetki vermediğiniz herkesin mesajı önce üstünün, sonra sizin onayınıza gelir.</p>
      <Select label="Velilerden gelen mesajları kim yönlendirsin?" placeholder="Kurucu" options={people.filter((m) => m.perms).map((m) => ({ value: m.uid, label: `${m.name} (${jobOf(m)})` }))}
        value={members[portal.inbox] ? portal.inbox : ''} onChange={(e) => savePortal({ inbox: e.target.value }).catch(onError)} />
      <p className="text-xs text-gray-500">Şikayetler ve isminin gizli kalmasını isteyenlerin mesajları her zaman doğrudan size gelir.</p>
      {!people.length && <p className="text-sm text-gray-500">Ekibinizde henüz başka kimse yok.</p>}
      <ul className="divide-y divide-gray-100 border border-gray-200 rounded-lg">
        {people.map((m) => (
          <li key={m.uid} className="p-3 space-y-2">
            <p className="font-medium text-gray-800">{m.name} <span className="text-sm font-normal text-gray-500">{jobOf(m)}</span></p>
            {m.perms ? (
              <CheckboxGroup label="" selected={[...(m.messaging?.direct ? ['direct'] : []), ...(m.messaging?.sees || [])]}
                options={[{ value: 'direct', label: 'Onaysız, doğrudan gönderebilir' },
                  ...(m.role === 'manager' ? [{ value: 'parent', label: 'Veli mesajlarını görür' }, { value: 'staff', label: 'Personel mesajlarını görür' }] : [])]}
                onToggle={(v) => (v === 'direct' ? setRight(m, { direct: !m.messaging?.direct }) : toggleSees(m, v))} />
            ) : <p className="text-sm text-yellow-800">Önce “Ekip ve Yetkiler” sayfasından yetkilerini onaylayın.</p>}
          </li>
        ))}
      </ul>
    </FormModal>
  );
};

const MessageCenter = () => {
  const { currentUser: { uid }, currentInstitution: { id: institutionId, members }, isOwner } = useAuth();
  const [months, setMonths] = useState(2);
  const { messages, waiting, received, loading, error, create, update, batch, newId } = useMessages(months);
  const { portal } = usePortal();
  const { notify, run, dialog } = useDialog();
  const [tab, setTab] = useState(null);
  const [open, setOpen] = useState(null); // { type, message }
  const member = members[uid];
  const me = { uid, name: member.name, label: jobOf(member) };
  const seesMore = isOwner || member.messaging?.sees?.length > 0;

  const tabs = [
    { id: 'waiting', label: 'Onayımı bekleyen', list: waiting },
    { id: 'received', label: 'Gelen', list: received },
    { id: 'sent', label: 'Gönderdiğim', list: messages.filter((m) => m.fromUid === uid) },
    ...(seesMore ? [{ id: 'all', label: 'Tümü', list: messages }] : [])
  ];
  const active = tabs.find((t) => t.id === tab) || (waiting.length ? tabs[0] : tabs[1]);
  const close = () => setOpen(null);

  const deliver = (message) => async (target, hiddenBody) => {
    if (hiddenBody === null) return update(message.id, deliverPatch(message, me, target, serverTime()));
    const id = newId();
    const { copy, patch } = hiddenDelivery(message, me, target, hiddenBody, id, today(), serverTime());
    const path = `institutions/${institutionId}/messages`;
    return batch([{ type: 'set', path, id, data: copy }, { type: 'update', path, id: message.id, data: patch }]);
  };
  const forward = (message) => run(() => update(message.id, forwardPatch(message, me, superiorOf(members, uid, message.viewers), serverTime())));

  const actions = (m) => {
    const buttons = [];
    if (awaits(m, uid, members)) {
      if (canDeliver(member, uid, m.side, portal.inbox)) buttons.push(<Button key="d" size="sm" icon={Send} onClick={() => setOpen({ type: 'deliver', message: m })}>İlgili Kişiye Gönder</Button>);
      if (!isOwner) buttons.push(<Button key="f" size="sm" variant={buttons.length ? 'outline' : 'primary'} icon={Check} onClick={() => forward(m)}>Onayla ve Gönder</Button>);
      buttons.push(<Button key="r" size="sm" variant="outline" icon={Undo2} onClick={() => setOpen({ type: 'return', message: m })}>Geri Gönder</Button>);
    }
    if (m.urgent && !Object.values(m.trail).some((t) => t.action === 'seen' && t.uid === uid)) buttons.push(<Button key="s" size="sm" icon={Eye} onClick={() => run(() => update(m.id, seenPatch(m, me, serverTime())))}>Gördüm</Button>);
    if (isReceived(m, uid) || m.urgent) buttons.push(<Button key="y" size="sm" variant="outline" icon={Reply} onClick={() => setOpen({ type: 'compose', message: m })}>Yanıtla</Button>);
    return buttons.length ? buttons : null;
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader title="Mesajlar" description={isOwner ? 'Kurumdaki tüm mesajlar sizin denetiminizde' : 'Yazdıklarınız ve size yazılanlar'}>
        {isOwner && <Button variant="outline" icon={KeyRound} onClick={() => setOpen({ type: 'rights' })}>Mesaj Yetkileri</Button>}
        <Button icon={PenLine} onClick={() => setOpen({ type: 'compose' })}>Yeni Mesaj</Button>
      </PageHeader>

      <div role="tablist" className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={active.id === t.id} onClick={() => setTab(t.id)}
            className={`px-4 py-2 rounded-lg text-sm font-medium ${active.id === t.id ? 'bg-primary-700 text-white' : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-100'}`}>
            {t.label}{t.id === 'waiting' && t.list.length > 0 && ` (${t.list.length})`}
          </button>
        ))}
      </div>

      <DataState loading={loading} error={error}>
        <div className="space-y-4 max-w-3xl">
          {!active.list.length && <Card><p className="text-center py-8 text-gray-500">Burada mesaj yok.</p></Card>}
          {active.list.map((m) => <MessageCard key={m.id} message={m} members={members}>{actions(m)}</MessageCard>)}
          {active.id !== 'waiting' && months < 12 && <Button variant="ghost" className="mx-auto" onClick={() => setMonths(Math.min(months + 3, 12))}>Daha eski mesajlar</Button>}
        </div>
      </DataState>

      {open?.type === 'compose' && <ComposeModal me={me} replyTo={open.message} onClose={close}
        onSend={async (data, direct) => { await create(data); setTab('sent'); notify('Mesaj gönderildi', direct ? 'İlgili kişiye iletildi.' : 'Onaylanınca ilgili kişiye iletilecek.'); }} />}
      {open?.type === 'deliver' && <DeliverModal message={open.message} onClose={close} onDeliver={deliver(open.message)} />}
      {open?.type === 'return' && <ReturnModal onClose={close} onReturn={(note) => update(open.message.id, returnPatch(open.message, me, note, serverTime()))} />}
      {open?.type === 'rights' && <RightsModal onClose={close} onError={(err) => run(() => { throw err; })} />}
      {dialog}
    </div>
  );
};

export default MessageCenter;

import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Building2, CalendarPlus, Copy, Edit2, GraduationCap, LogOut, MessageSquare, Minus, Plus, Search, Users } from 'lucide-react';
import { BrandName } from '../components/ui/BrandName';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { FormModal } from '../components/ui/FormModal';
import { Input, TextArea } from '../components/ui/Input';
import { Badge, DataState, IconButton, PageHeader, StatTiles } from '../components/ui/Page';
import { APP_NAME } from '../brand';
import { useAuth } from '../contexts/AuthContext';
import { PHONE_CODE } from '../verification';
import { useDialog } from '../hooks/useDialog';
import { useForm } from '../hooks/useForm';
import { useLive } from '../hooks/useLive';
import { commitBatch, newId } from '../services/firestore';
import { PACK_SIZE, YEARLY_PRICE, billingStatus, extendYear } from '../utils/billing';
import { addDays, formatDate, formatDateInput } from '../utils/dateHelpers';
import { byName, matches, money, openWhatsApp, toE164 } from '../utils/helpers';
import { validators } from '../utils/validation';
import logo from '../assets/logo.svg';

const INVITE_DAYS = 7;
const MAX_PACKS = 200;
const SCHEMA = {
  name: [validators.required('Okul adını yazın')],
  ownerName: [validators.required('Kurucunun adını yazın')],
  ownerEmail: [validators.required('Kurucu bu e-posta ile giriş yapacak'), validators.email()],
  phone: [validators.required('Şifre oluşturma kodu bu telefona gider'), validators.phone()],
  validUntil: [validators.required('Bitiş tarihini seçin')]
};
const fail = (userMessage) => { throw Object.assign(new Error('form'), { userMessage }); };
const endOf = (date) => new Date(`${date}T23:59:59`);

const statusOf = (school) => {
  if (!school.billing) return ['Paket yok', 'gray'];
  if (school.status.closed) return ['Süresi doldu', 'red'];
  if (school.status.inGrace) return ['Ek sürede', 'orange'];
  if (school.status.trial) return ['Deneme', 'blue'];
  return ['Aktif', 'green'];
};

const PackPicker = ({ packs, onChange, min }) => (
  <div>
    <p className="block text-sm font-medium text-gray-700 mb-2">Paket ({PACK_SIZE} öğrenci)</p>
    <div className="flex flex-wrap items-center gap-4 p-3 bg-primary-50 rounded-lg">
      <div className="flex items-center gap-2">
        <IconButton icon={Minus} label="Paket azalt" className="bg-white border border-gray-300 text-gray-700" onClick={() => onChange(Math.max(min, packs - 1))} />
        <span className="w-10 text-center text-2xl font-bold text-gray-800" aria-label="Paket sayısı">{packs}</span>
        <IconButton icon={Plus} label="Paket artır" className="bg-white border border-gray-300 text-gray-700" onClick={() => onChange(Math.min(MAX_PACKS, packs + 1))} />
      </div>
      <p className="text-sm text-gray-700"><strong>{packs * PACK_SIZE} öğrenci hakkı</strong><br />Yıllık liste fiyatı {money(packs * PACK_SIZE * YEARLY_PRICE)}, KDV dahil</p>
    </div>
  </div>
);

/** school yoksa yeni müşteri açar */
const SchoolModal = ({ school, onClose, onSave }) => {
  const minPacks = Math.max(1, Math.ceil((school?.status?.used || 0) / PACK_SIZE));
  const [packs, setPacks] = useState(Math.max(minPacks, Math.ceil((school?.billing?.seats || 30) / PACK_SIZE)));
  const { form, field, validate } = useForm({
    name: school?.name || '', ownerName: school?.ownerName || '', ownerEmail: school?.ownerEmail || '', phone: school?.phone || '', city: school?.city || '', note: school?.note || '',
    validUntil: formatDateInput(school?.billing && !school.status.trial ? school.billing.validUntil : extendYear(new Date()))
  }, SCHEMA);
  // Kurucu hesabını açtıktan sonra e-postası buradan değişmez; hesap artık onundur
  const emailLocked = !!school && !school.waiting;
  const save = () => {
    if (!validate()) return false;
    const { validUntil, ...info } = form;
    return onSave({
      info: { ...info, name: form.name.trim(), ownerName: form.ownerName.trim(), ownerEmail: form.ownerEmail.trim().toLowerCase() },
      plan: { plan: 'yearly', seats: packs * PACK_SIZE, validUntil: endOf(validUntil) }
    });
  };
  return (
    <FormModal isOpen onClose={onClose} onSubmit={save} title={school ? 'Okulu Düzenle' : 'Yeni Okul'} submitText={school ? 'Kaydet' : 'Okulu Oluştur'}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Input label="Okul adı" maxLength={100} {...field('name')} required />
        <Input label="Şehir" maxLength={60} {...field('city')} />
        <Input label="Kurucu adı soyadı" maxLength={100} {...field('ownerName')} required />
        <Input label="Kurucu telefonu" type="tel" placeholder="0532 111 2233" {...field('phone')} required />
        <Input label="Kurucu e-postası" type="email" readOnly={emailLocked} placeholder="Bu adresle giriş yapacak" {...field('ownerEmail')} required />
        <Input label="Kullanım bitişi" type="date" {...field('validUntil')} required />
      </div>
      <PackPicker packs={packs} onChange={setPacks} min={minPacks} />
      {school?.status?.trial && <p className="p-3 bg-blue-50 text-blue-800 rounded-lg text-sm">Bu okul denemede. Kaydedince ücretli pakete geçer.</p>}
      <TextArea label="Not (yalnızca firma görür)" rows={2} {...field('note')} />
      <p className="text-sm text-gray-500">Paket aktif öğrenci sayısını belirler. Öğretmen, çalışan ve veli hesapları ayrıca sayılmaz.</p>
    </FormModal>
  );
};

/** Firmanın müşteri ekranı. Okulların çocuk, veli, personel ve mesaj kayıtları burada okunamaz (firestore.rules). */
const FirmApp = () => {
  const { currentUser, signOut } = useAuth();
  const customers = useLive('customers');
  const billings = useLive('billing');
  const invites = useLive('ownerInvites');
  const supports = useLive('supportAccess');
  const { confirm, notify, run, dialog } = useDialog();
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null); // {}: yeni okul

  const ids = [...new Set([...customers.data, ...billings.data].map((x) => x.id))];
  const schools = ids.map((id) => {
    const raw = billings.data.find((b) => b.id === id);
    const billing = raw && { ...raw, validUntil: raw.validUntil.toDate() };
    const customer = customers.data.find((c) => c.id === id);
    return { ...customer, id, name: customer?.name || `Adı girilmemiş deneme (${id.slice(0, 5)})`, known: !!customer, billing, status: billing && billingStatus(billing), support: supports.data.find((a) => a.id === id && a.until.toDate() > new Date()), waiting: invites.data.find((i) => i.institutionId === id) };
  }).sort(byName);
  const shown = schools.filter((s) => matches(search, s.name, s.ownerName, s.ownerEmail, s.city));
  const paid = schools.filter((s) => s.billing && !s.status.trial);
  const ending = paid.filter((s) => s.status.daysLeft <= 30);

  const link = (invite) => `${window.location.origin}/kurucu-davet/${invite.id}`;
  const inviteOp = (institutionId, info) => ({
    type: 'set', path: 'ownerInvites', id: newId('ownerInvites'),
    data: { institutionId, institutionName: info.name, name: info.ownerName, email: info.ownerEmail, phone: toE164(info.phone), expiresAt: addDays(new Date(), INVITE_DAYS) }
  });

  const save = async ({ info, plan }) => {
    if (!editing.id) {
      if (customers.data.some((c) => c.name.toLocaleLowerCase('tr') === info.name.toLocaleLowerCase('tr'))) fail('Bu adla kayıtlı bir okul var.');
      const id = newId('customers');
      await commitBatch([
        { type: 'set', path: 'customers', id, data: { ...info, source: 'sale' } },
        { type: 'set', path: 'billing', id, data: { ...plan, activeIds: [] } },
        inviteOp(id, info)
      ]);
      notify('Okul hazır', 'Listeden “WhatsApp ile Teslim Et” düğmesiyle bağlantıyı kurucuya gönderin.');
      return;
    }
    const { waiting } = editing;
    await commitBatch([
      { type: 'set', path: 'customers', id: editing.id, data: { ...info, source: 'sale' } },
      { type: 'update', path: 'billing', id: editing.id, data: plan },
      // Bekleyen bağlantı eski ad veya e-postayla kalmasın
      ...(waiting && (waiting.email !== info.ownerEmail || waiting.institutionName !== info.name || waiting.name !== info.ownerName || waiting.phone !== toE164(info.phone))
        ? [{ type: 'delete', path: 'ownerInvites', id: waiting.id }, inviteOp(editing.id, info)] : [])
    ]);
  };

  const addPack = (s) => confirm({
    type: 'info', title: 'Paket Ekle', confirmText: 'Evet, Ekle', message: `${s.name}: öğrenci hakkı ${s.billing.seats} yerine ${s.billing.seats + PACK_SIZE} olacak. Hemen geçerli olur.`,
    action: () => commitBatch([{ type: 'update', path: 'billing', id: s.id, data: { seats: s.billing.seats + PACK_SIZE } }])
  });
  const extend = (s) => {
    const until = extendYear(s.status.closed ? new Date() : s.billing.validUntil);
    confirm({
      type: 'info', title: '1 Yıl Uzat', confirmText: 'Evet, Uzat', message: `${s.name}: kullanım bitişi ${formatDate(until)} olacak.`,
      action: () => commitBatch([{ type: 'update', path: 'billing', id: s.id, data: { validUntil: until } }])
    });
  };
  const renew = (s) => run(() => commitBatch([{ type: 'delete', path: 'ownerInvites', id: s.waiting.id }, inviteOp(s.id, s)]));
  const copy = (s) => run(async () => { await navigator.clipboard.writeText(link(s.waiting)); notify('Bağlantı kopyalandı', `Yalnızca ${s.waiting.email} hesabıyla çalışır.`); });
  const deliver = (s) => openWhatsApp(s.phone, `Merhaba ${s.ownerName}, ${s.name} için ${APP_NAME} hazır. ${s.waiting.email} adresinizle okulunuzu açın:\n${link(s.waiting)}`);

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-lg font-bold text-primary-800"><img src={logo} alt="" className="w-10 h-10" /><BrandName /> <Badge tone="purple">Firma</Badge></p>
          <div className="flex items-center gap-2 text-sm">
            <span className="hidden sm:inline text-gray-600">{currentUser.displayName || currentUser.email}</span>
            {PHONE_CODE && !currentUser.phoneNumber && <Link to="/telefon" className="px-3 py-2 rounded-lg text-primary-700 hover:bg-primary-50">Telefonumu Doğrula</Link>}
            <button onClick={signOut} className="flex items-center gap-1 px-3 py-2 rounded-lg text-red-600 hover:bg-red-50"><LogOut size={18} /> Çıkış Yap</button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto p-4 md:p-6 space-y-6">
        <PageHeader title="Müşterilerimiz" description="Okulları açın, paketlerini ve sürelerini yönetin">
          <Button icon={Plus} onClick={() => setEditing({})}>Yeni Okul</Button>
        </PageHeader>

        <StatTiles items={[
          { label: 'Müşteri Okul', value: paid.length, tone: 'purple', icon: Building2 },
          { label: 'Satılan Paket', value: paid.reduce((n, s) => n + s.billing.seats / PACK_SIZE, 0), tone: 'blue', icon: Users },
          { label: 'Aktif Öğrenci', value: paid.reduce((n, s) => n + s.status.used, 0), tone: 'green', icon: GraduationCap },
          { label: '30 Günde Bitecek', value: ending.length, tone: 'orange', icon: AlertTriangle }
        ]} />

        <Input aria-label="Ara" placeholder="Okul, kurucu veya şehir ara..." value={search} onChange={(e) => setSearch(e.target.value)} icon={Search} />

        <DataState loading={customers.loading || billings.loading || invites.loading} error={customers.error || billings.error || invites.error}
          empty={!shown.length} emptyText={schools.length ? 'Aramaya uyan okul yok.' : 'Henüz okul yok. “Yeni Okul” ile ilk müşterinizi açın.'}>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {shown.map((s) => {
              const [label, tone] = statusOf(s);
              const expired = s.waiting && s.waiting.expiresAt.toDate() < new Date();
              return (
                <Card key={s.id} className="!p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-lg font-semibold text-gray-800">{s.name}</h3>
                      <p className="text-sm text-gray-500 break-words">{[s.ownerName, s.ownerEmail, s.phone, s.city].filter(Boolean).join(' • ') || 'Kurucu bilgisi girilmemiş'}</p>
                    </div>
                    <Badge tone={tone}>{label}</Badge>
                  </div>
                  {s.billing && (
                    <div className="text-sm text-gray-700 space-y-2">
                      <div className="h-2 bg-gray-200 rounded-full overflow-hidden"><div className="h-full bg-primary-600" style={{ width: `${Math.min(100, (s.status.used / s.billing.seats) * 100)}%` }} /></div>
                      <p><strong>{s.status.used} / {s.billing.seats}</strong> öğrenci • {s.billing.seats / PACK_SIZE} paket • Bitiş {formatDate(s.billing.validUntil)}{!s.status.closed && ` (${s.status.daysLeft} gün)`}</p>
                    </div>
                  )}
                  {s.support && (
                    <p className="p-3 bg-orange-50 text-orange-900 rounded-lg text-sm">Destek izni verdi: {s.support.name}, {formatDate(s.support.until.toDate(), 'datetime')} tarihine kadar. <Link to={`/destek/${s.id}`} className="font-semibold underline">Ekranı Aç</Link></p>
                  )}
                  {s.note && <p className="text-sm text-gray-500 break-words">Not: {s.note}</p>}
                  {s.waiting && (
                    <div className="p-3 bg-yellow-50 rounded-lg space-y-2">
                      <p className="text-sm text-yellow-900">{expired ? 'Teslim bağlantısının süresi doldu.' : `Kurucu okulunu henüz açmadı. Bağlantı ${formatDate(s.waiting.expiresAt.toDate())} gününe kadar geçerli.`}</p>
                      <div className="flex flex-wrap gap-2">
                        {expired ? <Button size="sm" onClick={() => renew(s)}>Bağlantıyı Yenile</Button> : (
                          <>
                            <Button size="sm" variant="success" icon={MessageSquare} onClick={() => deliver(s)}>WhatsApp ile Teslim Et</Button>
                            <Button size="sm" variant="outline" icon={Copy} onClick={() => copy(s)}>Bağlantıyı Kopyala</Button>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                  {s.billing && (
                    <div className="flex flex-wrap gap-2 pt-3 border-t border-gray-100">
                      {!s.status.trial && <Button size="sm" variant="secondary" icon={Plus} onClick={() => addPack(s)}>{PACK_SIZE} Öğrenci Ekle</Button>}
                      {!s.status.trial && <Button size="sm" variant="outline" icon={CalendarPlus} onClick={() => extend(s)}>1 Yıl Uzat</Button>}
                      <Button size="sm" variant="outline" icon={Edit2} onClick={() => setEditing(s.known ? s : { ...s, name: '' })}>{s.status.trial ? 'Pakete Geçir' : 'Düzenle'}</Button>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        </DataState>
        <p className="text-sm text-gray-500">Bu ekran okulların çocuk, veli, personel ve mesaj kayıtlarını göremez. Kurucu “Kurum Ayarları” sayfasından süreli destek izni verirse seçtiği kişinin ekranını yalnızca bakmak için açabilirsiniz; mesajlar yine kapalıdır.</p>
      </main>

      {editing && <SchoolModal school={editing.id ? editing : null} onClose={() => setEditing(null)} onSave={save} />}
      {dialog}
    </div>
  );
};

export default FirmApp;

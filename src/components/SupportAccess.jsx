import React, { useState } from 'react';
import { Copy, LifeBuoy, MessageSquare, X } from 'lucide-react';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { Select } from './ui/Input';
import { useAuth } from '../contexts/AuthContext';
import { useDialog } from '../hooks/useDialog';
import { useFirestore } from '../hooks/useFirestore';
import { useLiveDoc } from '../hooks/useLive';
import { APP_NAME } from '../brand';
import { commitBatch, remove } from '../services/firestore';
import { formatDate } from '../utils/dateHelpers';
import { byName, openWhatsApp } from '../utils/helpers';
import { ROLES } from '../utils/roles';

const HOURS = [{ value: '1', label: '1 saat' }, { value: '4', label: '4 saat' }, { value: '24', label: '1 gün' }, { value: '72', label: '3 gün' }];

/** Kurucu, firmaya bir kullanıcının ekranını belli bir süre yalnızca görme izni verir. */
const SupportAccess = () => {
  const { currentUser, currentInstitution: { id, name, members } } = useAuth();
  const { data: guardians } = useFirestore('guardians');
  const { data: access, loading } = useLiveDoc('supportAccess', id);
  const { notify, run, dialog } = useDialog();
  const [who, setWho] = useState(currentUser.uid);
  const [hours, setHours] = useState('4');

  const people = [
    ...Object.entries(members).map(([uid, m]) => ({ uid, kind: 'staff', name: m.name, label: `${m.name} (${m.job || ROLES[m.role]})` })).sort(byName),
    ...guardians.map((g) => ({ uid: g.id, kind: 'parent', name: g.name, label: `${g.name} (Veli)` })).sort(byName)
  ];
  const until = access?.until.toDate();
  const active = until > new Date();
  const link = `${window.location.origin}/destek/${id}`;

  const grant = () => run(async () => {
    const person = people.find((p) => p.uid === who);
    await commitBatch([{
      type: 'set', path: 'supportAccess', id,
      data: { uid: person.uid, kind: person.kind, name: person.name, institutionName: name, until: new Date(Date.now() + Number(hours) * 3600000), openedAt: null }
    }]);
  });

  return (
    <Card className="space-y-4">
      <div>
        <h3 className="flex items-center gap-2 font-semibold text-gray-800"><LifeBuoy size={20} className="text-primary-600" /> Destek İzni</h3>
        <p className="text-sm text-gray-500">Bir sorun yaşarsanız {APP_NAME} ekibinin seçtiğiniz kişinin ekranını görmesine izin verin. Yalnızca bakabilir, hiçbir şeyi değiştiremez. Mesajlar ve davet bağlantıları gösterilmez. İzin vermediğiniz sürece kimse göremez.</p>
      </div>
      {!loading && (active ? (
        <div className="p-4 bg-green-50 rounded-lg space-y-3">
          <p className="text-sm text-green-900"><strong>{access.name}</strong> ekranı için izin açık. Bitiş: {formatDate(until, 'datetime')}. {access.openedAt ? `Destek ekibi ${formatDate(access.openedAt.toDate(), 'datetime')} tarihinde açtı.` : 'Henüz açılmadı.'}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="success" icon={MessageSquare} onClick={() => openWhatsApp('', `${name} için destek izni verdim. ${access.name} ekranını ${formatDate(until, 'datetime')} tarihine kadar görebilirsiniz:\n${link}`)}>WhatsApp ile Gönder</Button>
            <Button size="sm" variant="outline" icon={Copy} onClick={() => run(async () => { await navigator.clipboard.writeText(link); notify('Bağlantı kopyalandı', 'Bu bağlantıyı yalnızca destek ekibi açabilir.'); })}>Bağlantıyı Kopyala</Button>
            <Button size="sm" variant="danger" icon={X} onClick={() => run(() => remove('supportAccess', id))}>İzni Kapat</Button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <Select label="Kimin ekranı" options={people.map((p) => ({ value: p.uid, label: p.label }))} value={who} onChange={(e) => setWho(e.target.value || currentUser.uid)} />
          <Select label="Ne kadar süre" options={HOURS} value={hours} onChange={(e) => setHours(e.target.value || '4')} />
          <Button icon={LifeBuoy} onClick={grant}>İzin Ver</Button>
        </div>
      ))}
      {dialog}
    </Card>
  );
};

export default SupportAccess;

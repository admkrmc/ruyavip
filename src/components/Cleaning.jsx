import React, { useState } from 'react';
import { AlertTriangle, CheckCircle, Edit2, ListChecks, Plus, Sparkles, Trash2, UserPlus } from 'lucide-react';
import { Card } from './ui/Card';
import { Button } from './ui/Button';
import { Input, Select } from './ui/Input';
import { FormModal } from './ui/FormModal';
import { Badge, CheckboxGroup, DataState, IconButton, PageHeader } from './ui/Page';
import { useAuth } from '../contexts/AuthContext';
import { useFirestore } from '../hooks/useFirestore';
import { useDialog } from '../hooks/useDialog';
import { useMyAreas } from '../hooks/useCleaning';
import { CLEANER_JOB, COMMON_AREAS, GENERAL_AREA, SIMPLE_AREAS, activeAreas, classAreaId, memberList, receivers } from '../utils/cleaning';
import { formatDate } from '../utils/dateHelpers';
import { byName, today, toOptions } from '../utils/helpers';

const names = (list) => list.map((m) => m.name).join(', ');
const timeOf = (log) => (log.createdAt ? formatDate(log.createdAt, 'time') : 'gönderiliyor');
const oldestFirst = (a, b) => (a.createdAt || Infinity) - (b.createdAt || Infinity);
const same = (a, b) => a.trim().toLocaleLowerCase('tr') === b.trim().toLocaleLowerCase('tr');

/** Görevlinin ekranı: yalnızca kendi alanları ve onay düğmesi */
const MyAreas = ({ areas, loading, error }) => {
  const { currentUser, currentInstitution, billing } = useAuth();
  const { data: logs, add } = useFirestore('cleaningLogs', { where: [['uid', '==', currentUser.uid], ['date', '==', today()]] });
  const { confirm, dialog } = useDialog();

  const approve = (area) => confirm({
    type: 'success', title: `${area.name}: temizlik yapıldı mı?`, confirmText: 'Evet, Yapıldı',
    message: `Tarih ve saatiyle şu kişilere bildirilecek: ${names(receivers(currentInstitution.members, area.className))}.`,
    action: () => add({
      areaId: area.id, areaName: area.name, className: area.className,
      uid: currentUser.uid, name: currentInstitution.members[currentUser.uid].name, date: today()
    })
  });

  return (
    <DataState loading={loading} error={error} empty={!areas.length} emptyText="Size henüz temizlik alanı atanmadı. Kurucunuz “Temizlik” sayfasından atayabilir.">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[...areas].sort(byName).map((area) => {
          const done = logs.filter((l) => l.areaId === area.id).sort(oldestFirst);
          return (
            <Card key={area.id} className={done.length ? 'border-l-4 border-green-500' : ''}>
              <div className="flex items-start justify-between gap-2 mb-3">
                <h3 className="text-xl font-semibold text-gray-800">{area.name}</h3>
                <Badge tone={area.className ? 'blue' : 'purple'}>{area.className ? 'Sınıf' : 'Ortak alan'}</Badge>
              </div>
              <p className={`mb-4 text-sm ${done.length ? 'text-green-700 font-medium' : 'text-gray-500'}`}>
                {done.length ? `Bugün yapıldı: ${done.map(timeOf).join(', ')}` : 'Bugün henüz onaylanmadı'}
              </p>
              <Button icon={CheckCircle} disabled={billing.closed} variant={done.length ? 'outline' : undefined} onClick={() => approve(area)} className="w-full">
                {done.length ? 'Tekrar Temizlendi' : 'Temizlik Yapıldı'}
              </Button>
            </Card>
          );
        })}
      </div>
      {dialog}
    </DataState>
  );
};

/** Alanlar, görevliler ve seçilen günün kayıtları */
const Overview = () => {
  const { currentInstitution, canEdit } = useAuth();
  const editable = canEdit('cleaning');
  const [date, setDate] = useState(today());
  const areasQuery = useFirestore('cleaningAreas');
  const logsQuery = useFirestore('cleaningLogs', { where: [['date', '==', date]] });
  const { confirm, dialog } = useDialog();
  const [editing, setEditing] = useState(null); // { id?, name, className, people }
  const [assigning, setAssigning] = useState(null); // { uid, areaIds }
  const [picking, setPicking] = useState(null); // hazır listeden: { names, people }
  const [formError, setFormError] = useState('');

  const { classes, members } = currentInstitution;
  const saved = activeAreas(areasQuery.data, classes);
  const common = saved.filter((a) => !a.className).sort(byName);
  // Sınıflar kendiliğinden listelenir; kaydı ilk görevli atanınca oluşur
  const classAreas = classes.map((c) => saved.find((a) => a.className === c) || { id: classAreaId(c), name: c, className: c, people: [] });
  const all = [...common, ...classAreas];

  const staff = memberList(members).filter((m) => m.role !== 'owner')
    .sort((a, b) => (b.job === CLEANER_JOB) - (a.job === CLEANER_JOB) || byName(a, b));
  const staffOptions = staff.map((m) => ({ value: m.uid, label: `${m.name} (${m.job || 'Çalışan'})` }));
  const peopleOf = (area) => staff.filter((m) => area.people.includes(m.uid));
  const idle = staff.filter((m) => m.job === CLEANER_JOB && !all.some((a) => a.people.includes(m.uid)));
  const missing = (list, shown = []) => list.filter((name) => !shown.includes(name) && !all.some((a) => same(a.name, name)));
  const simple = missing(SIMPLE_AREAS);
  // Sade listede de olan adlar ikinci kez gösterilmez
  const detailed = COMMON_AREAS.map(([group, list]) => [group, missing(list, SIMPLE_AREAS)]).filter(([, list]) => list.length);
  const hasGeneral = common.some((a) => same(a.name, GENERAL_AREA));
  const flip = (list, value) => (list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);

  const openPresets = (full) => { setFormError(''); setPicking({ names: [], people: [], full: full || !simple.length }); };
  const openGeneral = () => openArea({ name: GENERAL_AREA, people: staff.filter((m) => m.job === CLEANER_JOB).map((m) => m.uid) });
  const openArea = (area) => { setFormError(''); setEditing({ name: '', className: '', people: [], ...area }); };
  const openPerson = (uid = '') => { setFormError(''); setAssigning({ uid, areaIds: all.filter((a) => a.people.includes(uid)).map((a) => a.id) }); };

  const record = ({ name, className, people }) => ({ name: name.trim(), className, people: people.filter((uid) => members[uid]) });
  const saveArea = async () => {
    const name = editing.name.trim();
    if (!name) { setFormError('Alan adını yazın.'); return false; }
    if (all.some((a) => a.id !== editing.id && same(a.name, name))) { setFormError('Bu adda bir alan zaten var.'); return false; }
    await areasQuery.set(editing.id || areasQuery.newId(), record(editing));
  };
  const savePresets = async () => {
    if (!picking.names.length) { setFormError('En az bir alan işaretleyin.'); return false; }
    await areasQuery.batch(picking.names.map((name) => ({ type: 'set', id: areasQuery.newId(), data: record({ name, className: '', people: picking.people }) })));
  };
  const savePerson = async () => {
    if (!assigning.uid) { setFormError('Kişi seçin.'); return false; }
    const ops = all.filter((a) => a.people.includes(assigning.uid) !== assigning.areaIds.includes(a.id))
      .map((a) => ({ type: 'set', id: a.id, data: record({ ...a, people: flip(a.people, assigning.uid) }) }));
    if (ops.length) await areasQuery.batch(ops);
  };

  const section = (title, hint, list) => (
    <Card>
      <h3 className="text-lg font-semibold text-gray-800">{title}</h3>
      <p className="text-sm text-gray-500 mb-2">{hint}</p>
      {!list.length && <p className="py-4 text-sm text-gray-500">Henüz alan yok.</p>}
      <ul className="divide-y divide-gray-100">
        {list.map((area) => {
          const people = peopleOf(area);
          const done = logsQuery.data.filter((l) => l.areaId === area.id).sort(oldestFirst);
          return (
            <li key={area.id} className="flex flex-wrap items-center gap-3 py-3">
              <div className="flex-1 min-w-[180px]">
                <p className="font-medium text-gray-800">{area.name}</p>
                <p className="text-sm text-gray-500">{people.length ? `Görevli: ${names(people)}` : area.className && hasGeneral ? 'Genel temizlik kapsamında' : 'Görevli atanmadı'}</p>
                {area.className && (people.length > 0 || !hasGeneral) && <p className="text-xs text-gray-500">Bildirim: {names(receivers(members, area.className))}</p>}
              </div>
              <div className="text-sm text-right">
                {done.map((l) => <p key={l.id} className="text-green-700 font-medium">{timeOf(l)} • {l.name}</p>)}
                {!done.length && <Badge tone={people.length ? 'yellow' : 'gray'}>{people.length ? 'Onay yok' : area.className && hasGeneral ? 'Ayrı takip yok' : 'Görevli yok'}</Badge>}
              </div>
              {editable && (
                <div className="flex">
                  <IconButton icon={Edit2} label={`${area.name} görevlilerini düzenle`} onClick={() => openArea(area)} className="text-primary-600 hover:bg-primary-50" />
                  {!area.className && <IconButton icon={Trash2} label={`${area.name} alanını sil`} className="text-red-600 hover:bg-red-50" onClick={() => confirm({
                    title: 'Alanı Sil', message: `${area.name} listeden kaldırılacak. Geçmiş temizlik kayıtları silinmez.`, action: () => areasQuery.remove(area.id)
                  })} />}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );

  return (
    <DataState loading={areasQuery.loading || logsQuery.loading} error={areasQuery.error || logsQuery.error}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Input label="Gün" type="date" value={date} max={today()} onChange={(e) => e.target.value && setDate(e.target.value)} />
        {editable && (
          <div className="flex flex-wrap gap-3">
            <Button variant="outline" icon={UserPlus} onClick={() => openPerson()} disabled={!staff.length}>Kişiye Alan Ata</Button>
            <Button variant="outline" icon={Plus} onClick={() => openArea()}>Başka Alan Yaz</Button>
            {(simple.length > 0 || detailed.length > 0) && <Button icon={ListChecks} onClick={() => openPresets(false)}>Hazır Listeden Ekle</Button>}
          </div>
        )}
      </div>

      {editable && !staff.length && <p className="p-4 bg-blue-50 text-blue-800 rounded-lg text-sm">Görevli atamak için önce temizlik personelini ekleyip davet edin. Daveti kabul edince burada görünür.</p>}
      {editable && idle.length > 0 && (
        <div role="status" className="flex flex-wrap items-center gap-2 p-4 bg-yellow-50 text-yellow-900 rounded-lg text-sm">
          <AlertTriangle size={18} className="shrink-0" /> Henüz alanı olmayan temizlik personeli:
          {idle.map((m) => <button key={m.uid} onClick={() => openPerson(m.uid)} className="font-semibold underline">{m.name}</button>)}
        </div>
      )}

      {editable && !common.length && (
        <Card>
          <h3 className="text-lg font-semibold text-gray-800 mb-1">Okulunuza uygun olanı seçin</h3>
          <p className="text-sm text-gray-500 mb-4">Sonradan istediğiniz zaman alan ekleyip çıkarabilirsiniz.</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              [Sparkles, 'Genel temizlik', 'Butik okullar için. Tüm okul tek alan olur, görevli tek düğmeyle onaylar.', openGeneral],
              [ListChecks, 'Bölüm bölüm takip', 'Daha büyük okullar için. Koridor, oyun odası, uyku odası gibi her bölüm ayrı onaylanır.', () => openPresets(true)]
            ].map(([Icon, title, text, onClick]) => (
              <button key={title} type="button" onClick={onClick} className="flex items-start gap-3 p-4 text-left rounded-xl border-2 border-gray-200 hover:border-primary-500 hover:bg-primary-50">
                <Icon size={24} className="shrink-0 text-primary-600" />
                <span><strong className="block text-gray-800">{title}</strong><span className="text-sm text-gray-600">{text}</span></span>
              </button>
            ))}
          </div>
        </Card>
      )}

      {section('Ortak alanlar', `Bildirim: ${names(receivers(members, '')) || 'kimse'}`, common)}
      {section('Sınıflar', hasGeneral ? 'İsterseniz sınıflara ayrıca görevli atayın; o zaman bildirim sınıfın öğretmenine gider' : 'Bildirim, sınıfın öğretmenine gider', classAreas)}

      <FormModal isOpen={!!editing} onClose={() => setEditing(null)} onSubmit={saveArea} title={editing?.className ? `${editing.name} Temizliği` : editing?.id ? 'Alanı Düzenle' : 'Yeni Temizlik Alanı'}>
        {editing && !editing.className && (
          <Input label="Alan adı" placeholder="Örn: 2. kat koridoru" maxLength={60} value={editing.name} error={formError} onChange={(e) => setEditing({ ...editing, name: e.target.value })} required />
        )}
        {editing && <CheckboxGroup label="Görevliler (birden fazla seçebilirsiniz)" options={staffOptions} selected={editing.people}
          onToggle={(uid) => setEditing({ ...editing, people: flip(editing.people, uid) })} emptyText="Daveti kabul etmiş personel yok." />}
      </FormModal>

      <FormModal isOpen={!!picking} onClose={() => setPicking(null)} onSubmit={savePresets} title="Hazır Listeden Ekle" submitText={picking?.names.length ? `${picking.names.length} Alanı Ekle` : 'Ekle'}>
        {picking && (
          <>
            <p className="text-sm text-gray-600">Okulunuzda olan bölümleri işaretleyin. Sınıflar zaten otomatik listelenir.</p>
            {simple.length > 0 && <CheckboxGroup label="Sade liste" options={toOptions(simple)} selected={picking.names}
              onToggle={(name) => { setFormError(''); setPicking({ ...picking, names: flip(picking.names, name) }); }} />}
            {!picking.full && detailed.length > 0 && <Button variant="outline" icon={Plus} onClick={() => setPicking({ ...picking, full: true })}>Kapsamlı Listeyi Göster</Button>}
            {picking.full && detailed.map(([group, list]) => (
              <CheckboxGroup key={group} label={group} options={toOptions(list)} selected={picking.names}
                onToggle={(name) => { setFormError(''); setPicking({ ...picking, names: flip(picking.names, name) }); }} />
            ))}
            {staff.length > 0 && <CheckboxGroup label="Bu alanların görevlileri (sonra da atayabilirsiniz)" options={staffOptions} selected={picking.people}
              onToggle={(uid) => setPicking({ ...picking, people: flip(picking.people, uid) })} />}
            {formError && <p role="alert" className="text-sm text-red-700">{formError}</p>}
          </>
        )}
      </FormModal>

      <FormModal isOpen={!!assigning} onClose={() => setAssigning(null)} onSubmit={savePerson} title="Kişiye Alan Ata">
        {assigning && (
          <>
            <Select label="Kişi" options={staffOptions} value={assigning.uid} error={formError} onChange={(e) => openPerson(e.target.value)} required />
            {assigning.uid && <CheckboxGroup label="Temizleyeceği alanlar" selected={assigning.areaIds}
              options={all.map((a) => ({ value: a.id, label: a.className ? `${a.name} (sınıf)` : a.name }))}
              onToggle={(id) => setAssigning({ ...assigning, areaIds: flip(assigning.areaIds, id) })} emptyText="Önce alan ekleyin." />}
          </>
        )}
      </FormModal>
      {dialog}
    </DataState>
  );
};

const Cleaning = () => {
  const { canView } = useAuth();
  const mine = useMyAreas();
  const overview = canView('cleaning');
  const showMine = !overview || mine.areas.length > 0;

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader title="Temizlik" description={overview ? 'Alanlar, görevliler ve günlük onaylar' : `Temizlik alanlarınız • ${formatDate(today(), 'full')}`} />
      {showMine && <MyAreas areas={mine.areas} loading={mine.loading} error={mine.error} />}
      {overview && <Overview />}
    </div>
  );
};

export default Cleaning;

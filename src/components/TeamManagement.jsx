import React, { useState } from 'react';
import { AlertTriangle, Copy, Edit3, Eye, KeyRound, MessageSquare, Minus, Trash2, UserPlus } from 'lucide-react';
import AccessModal from './AccessModal';
import DelegationCard from './DelegationCard';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { Avatar, Badge, DataState, IconButton, PageHeader } from './ui/Page';
import { useAuth } from '../contexts/AuthContext';
import { useFirestore } from '../hooks/useFirestore';
import { useDialog } from '../hooks/useDialog';
import { ROLES } from '../utils/roles';
import { LEVELS, MODULES, managedJobs as managedJobsOf, memberAccess } from '../utils/permissions';
import { CLEANER_JOB } from '../utils/cleaning';
import { APP_NAME } from '../brand';
import { formatDate } from '../utils/dateHelpers';
import { byName, openWhatsApp } from '../utils/helpers';

const TONES = { owner: 'purple', manager: 'blue', teacher: 'green' };
const LEVEL_ICONS = { none: [Minus, 'text-gray-300'], view: [Eye, 'text-blue-600'], edit: [Edit3, 'text-primary-700'] };
const jobOf = (m) => m.job || ROLES[m.role];

const TeamManagement = () => {
  const { currentUser, currentInstitution, changeMember, isOwner, managedJobs, canManageMember } = useAuth();
  const { data: invites, loading, error, remove } = useFirestore('invites', isOwner ? {} : { where: [['job', 'in', managedJobs]] });
  const { confirm, notify, run, dialog } = useDialog();
  const [editing, setEditing] = useState(null); // {}: yeni davet, { uid }: üye

  const members = Object.entries(currentInstitution.members).map(([uid, m]) => ({ uid, ...m }))
    .filter((m) => isOwner || canManageMember(m.uid)) // devredilen kişi yalnızca yönettiklerini görür
    .sort((a, b) => (b.role === 'owner') - (a.role === 'owner') || byName(a, b));
  const unapproved = members.filter((m) => m.role !== 'owner' && !m.perms);
  const classText = (m) => {
    const { allClasses, perms } = memberAccess(m);
    if (perms.students === 'none' && perms.allergies === 'none') return 'Çocuk bilgisi görmez';
    return allClasses ? 'Tüm sınıflar' : m.classes.join(', ') || 'Sınıf atanmadı';
  };
  const link = (invite) => `${window.location.origin}/davet/${currentInstitution.id}/${invite.id}`;

  const copy = (invite) => run(async () => {
    await navigator.clipboard.writeText(link(invite));
    notify('Bağlantı kopyalandı', `${invite.name} kişisine gönderin. Bağlantı yalnızca ${invite.email} hesabıyla çalışır.`);
  });

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader title="Ekip ve Yetkiler" description={isOwner ? 'Kimin neyi göreceğini siz belirlersiniz' : `Kurucu size şu görevlerin yetkisini verdi: ${managedJobs.join(', ')}`}>
        <Button icon={UserPlus} onClick={() => setEditing({})}>Kişi Davet Et</Button>
      </PageHeader>

      {unapproved.length > 0 && (
        <p role="status" className="flex items-start gap-2 p-4 bg-yellow-50 text-yellow-900 rounded-lg text-sm">
          <AlertTriangle size={18} className="shrink-0" />
          {unapproved.map((m) => m.name).join(', ')} için yetki onayı yok, varsayılan yetkilerle çalışıyor. Anahtar simgesine basıp görevini seçin ve onaylayın.
        </p>
      )}

      <Card>
        {!members.length && <p className="py-6 text-center text-gray-500">Yönettiğiniz görevlerde henüz kimse yok. “Kişi Davet Et” ile ekleyebilirsiniz.</p>}
        <ul className="divide-y divide-gray-100">
          {members.map((m) => (
            <li key={m.uid} className="flex flex-wrap items-center gap-3 py-3">
              <Avatar name={m.name} />
              <div className="flex-1 min-w-[160px]">
                <p className="font-medium text-gray-800">{m.name}{m.uid === currentUser.uid && ' (siz)'}</p>
                <p className="text-sm text-gray-500 break-all">{m.email} • {classText(m)}</p>
                {m.role !== 'owner' && managedJobsOf(m).length > 0 && <p className="text-sm text-primary-700">Yetkisini ayarladığı görevler: {managedJobsOf(m).join(', ')}</p>}
              </div>
              {m.role !== 'owner' && !m.perms && <Badge tone="yellow">Onay bekliyor</Badge>}
              <Badge tone={TONES[m.role]}>{jobOf(m)}</Badge>
              {m.role !== 'owner' && (
                <div className="flex">
                  <IconButton icon={KeyRound} label={`${m.name} yetkilerini düzenle`} onClick={() => setEditing(m)} className="text-primary-600 hover:bg-primary-50" />
                  <IconButton icon={Trash2} label={`${m.name} kişisini çıkar`} className="text-red-600 hover:bg-red-50" onClick={() => confirm({
                    title: 'Kişiyi Çıkar', confirmText: 'Evet, Çıkar', message: `${m.name} artık bu kurumun kayıtlarını göremeyecek. Girdiği kayıtlar silinmez.`,
                    action: () => changeMember(m.uid, null)
                  })} />
                </div>
              )}
            </li>
          ))}
        </ul>
      </Card>

      <DataState loading={loading} error={error}>
        {invites.length > 0 && (
          <Card>
            <h3 className="font-semibold text-gray-800 mb-1">Bekleyen davetler</h3>
            <p className="text-sm text-gray-500 mb-3">E-posta otomatik gönderilmez. Bağlantıyı kişiye siz iletin.</p>
            <ul className="divide-y divide-gray-100">
              {[...invites].sort(byName).map((i) => (
                <li key={i.id} className="flex flex-wrap items-center gap-3 py-3">
                  <div className="flex-1 min-w-[180px]">
                    <p className="font-medium text-gray-800">{i.name} <Badge tone={TONES[i.role]}>{jobOf(i)}</Badge></p>
                    <p className="text-sm text-gray-500 break-all">
                      {i.email} • {i.expiresAt.toDate() < new Date() ? 'Süresi doldu' : `Son gün: ${formatDate(i.expiresAt.toDate())}`}
                    </p>
                  </div>
                  <Button size="sm" variant="outline" icon={Copy} onClick={() => copy(i)}>Bağlantıyı Kopyala</Button>
                  <IconButton icon={MessageSquare} label="WhatsApp ile gönder" className="text-green-600 hover:bg-green-50"
                    onClick={() => openWhatsApp(i.phone, `Merhaba ${i.name}, ${currentInstitution.name} sizi ${APP_NAME} uygulamasına davet etti. ${i.email} adresinizle katılın:\n${link(i)}`)} />
                  <IconButton icon={Trash2} label={`${i.name} davetini iptal et`} className="text-red-600 hover:bg-red-50" onClick={() => run(() => remove(i.id))} />
                </li>
              ))}
            </ul>
          </Card>
        )}
      </DataState>

      {isOwner && <DelegationCard members={members} onSaved={() => notify('Kaydedildi', 'Yetki verdiğiniz kişilerin menüsünde “Ekip ve Yetkiler” açıldı. Değişiklik hemen geçerli.')} />}

      {members.length > 0 && <Card>
        <h3 className="font-semibold text-gray-800">Kim neyi görüyor?</h3>
        <p className="flex flex-wrap gap-4 text-sm text-gray-500 mt-1 mb-3">
          {Object.entries(LEVEL_ICONS).map(([level, [Icon, color]]) => <span key={level} className="flex items-center gap-1"><Icon size={16} className={color} /> {LEVELS[level]}</span>)}
        </p>
        <div className="overflow-x-auto">
          <table className="text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-left text-gray-600">
                <th className="py-2 pr-4 font-medium">Kişi</th>
                {MODULES.map((m) => <th key={m.id} className="py-2 px-2 font-medium text-center align-bottom">{m.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {members.map((m) => {
                const { perms } = memberAccess(m);
                return (
                  <tr key={m.uid} className="border-b border-gray-100">
                    <td className="py-2 pr-4 whitespace-nowrap font-medium text-gray-800">{m.name}<span className="block text-xs font-normal text-gray-500">{jobOf(m)}</span></td>
                    {MODULES.map(({ id, label }) => {
                      const [Icon, color] = LEVEL_ICONS[perms[id]];
                      return <td key={id} className="py-2 px-2 text-center"><Icon size={18} className={`inline ${color}`} aria-label={`${label}: ${LEVELS[perms[id]]}`} /></td>;
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>}

      {editing && (
        <AccessModal person={editing} onClose={() => setEditing(null)}
          onSaved={(data) => editing.uid
            ? notify('Yetkiler kaydedildi', `${editing.name} için yeni yetkiler hemen geçerli.`)
            : notify('Davet hazır', `Bağlantıyı “Bekleyen davetler” bölümünden kopyalayıp kişiye gönderin.${data.job === CLEANER_JOB ? ' Katılınca “Temizlik” sayfasından alanlarını atayın.' : ''}`)} />
      )}
      {dialog}
    </div>
  );
};

export default TeamManagement;

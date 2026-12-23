import React, { useState } from 'react';
import { Bell, MessageSquare, SprayCan } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useCleaningNotices } from '../hooks/useCleaning';
import { URGENT, lastTime } from '../utils/messaging';
import { formatDate } from '../utils/dateHelpers';

/** Okundu bilgisi bu cihazda tutulur. */
const NotificationBell = ({ inbox, onOpenMessages }) => {
  const { currentUser, currentInstitution } = useAuth();
  const { notices: cleaned } = useCleaningNotices();
  const messageNotice = (m, title) => ({ id: m.id, icon: MessageSquare, at: lastTime(m) || new Date(), title, by: m.confidential ? 'İsmi gizli' : m.fromName, message: true });
  const notices = [
    ...cleaned.map((n) => ({ id: n.id, icon: SprayCan, at: n.createdAt, title: `${n.areaName}: temizlik yapıldı`, by: n.name })),
    ...inbox.waiting.map((m) => messageNotice(m, 'Onayınızı bekleyen mesaj')),
    ...inbox.received.map((m) => messageNotice(m, m.urgent ? `${m.studentName}: ${URGENT[m.type]?.label}` : 'Yeni mesaj'))
  ].sort((a, b) => b.at - a.at).slice(0, 30);
  const storageKey = `temizlikOkundu:${currentInstitution.id}:${currentUser.uid}`;
  const [seen, setSeen] = useState({ key: null, at: 0 });
  const [open, setOpen] = useState(false);

  const seenAt = seen.key === storageKey ? seen.at : Number(localStorage.getItem(storageKey)) || 0;
  const isNew = (n) => n.at.getTime() > seenAt;
  const unread = notices.filter(isNew).length;

  const close = () => {
    setOpen(false);
    if (!unread) return;
    const at = notices[0].at.getTime();
    localStorage.setItem(storageKey, at);
    setSeen({ key: storageKey, at });
  };

  return (
    <div className="relative">
      <button aria-label={unread ? `Bildirimler, ${unread} yeni` : 'Bildirimler'} aria-expanded={open} onClick={() => (open ? close() : setOpen(true))}
        className="relative p-2 rounded-lg text-gray-600 hover:bg-gray-100">
        <Bell className="w-6 h-6" />
        {unread > 0 && <span className="absolute top-0 right-0 min-w-5 h-5 px-1 rounded-full bg-red-600 text-white text-xs font-bold flex items-center justify-center">{unread > 99 ? '99+' : unread}</span>}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={close} />
          <section aria-label="Bildirimler" className="fixed sm:absolute inset-x-4 sm:inset-x-auto sm:right-0 top-16 sm:top-12 z-50 sm:w-96 max-h-[70vh] overflow-y-auto bg-white rounded-xl shadow-2xl border border-gray-200">
            <h3 className="p-4 font-semibold text-gray-800 border-b border-gray-200">Bildirimler</h3>
            {!notices.length && <p className="p-6 text-center text-sm text-gray-500">Bildirim yok.</p>}
            <ul className="divide-y divide-gray-100">
              {notices.map((n) => (
                <li key={n.id} className={`flex gap-3 p-4 ${isNew(n) ? 'bg-primary-50' : ''}`}>
                  <n.icon size={20} className="shrink-0 mt-0.5 text-primary-600" />
                  <div>
                    {n.message
                      ? <button onClick={() => { close(); onOpenMessages(); }} className="text-left font-medium text-primary-700 underline">{n.title}</button>
                      : <p className="font-medium text-gray-800">{n.title}</p>}
                    <p className="text-sm text-gray-500">{formatDate(n.at, 'datetime')} • {n.by}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
};

export default NotificationBell;

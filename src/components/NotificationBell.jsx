import React, { useState } from 'react';
import { Bell, SprayCan } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useCleaningNotices } from '../hooks/useCleaning';
import { formatDate } from '../utils/dateHelpers';

/** Okundu bilgisi bu cihazda tutulur. */
const NotificationBell = () => {
  const { currentUser, currentInstitution } = useAuth();
  const { enabled, notices } = useCleaningNotices();
  const storageKey = `temizlikOkundu:${currentInstitution.id}:${currentUser.uid}`;
  const [seen, setSeen] = useState({ key: null, at: 0 });
  const [open, setOpen] = useState(false);
  if (!enabled) return null;

  const seenAt = seen.key === storageKey ? seen.at : Number(localStorage.getItem(storageKey)) || 0;
  const isNew = (n) => n.createdAt.getTime() > seenAt;
  const unread = notices.filter(isNew).length;

  const close = () => {
    setOpen(false);
    if (!unread) return;
    const at = notices[0].createdAt.getTime();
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
            {!notices.length && <p className="p-6 text-center text-sm text-gray-500">Son günlerde bildirim yok.</p>}
            <ul className="divide-y divide-gray-100">
              {notices.map((n) => (
                <li key={n.id} className={`flex gap-3 p-4 ${isNew(n) ? 'bg-primary-50' : ''}`}>
                  <SprayCan size={20} className="shrink-0 mt-0.5 text-primary-600" />
                  <div>
                    <p className="font-medium text-gray-800">{n.areaName}: temizlik yapıldı</p>
                    <p className="text-sm text-gray-500">{formatDate(n.createdAt, 'datetime')} • {n.name}</p>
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

import { useAuth } from '../contexts/AuthContext';
import { useFirestore } from './useFirestore';
import { useLive } from './useLive';
import { awaits, isReceived, lastTime, trailOf } from '../utils/messaging';
import { addDays, formatDateInput } from '../utils/dateHelpers';
import { today } from '../utils/helpers';

const lastMonths = (count) => Array.from({ length: count }, (_, i) => {
  const now = new Date();
  return formatDateInput(new Date(now.getFullYear(), now.getMonth() - i, 1)).slice(0, 7);
});
const lastDays = (count) => Array.from({ length: count }, (_, i) => formatDateInput(addDays(new Date(), -i)));

const merge = (...lists) => [...new Map(lists.flat().map((m) => [m.id, m])).values()]
  .sort((a, b) => (lastTime(b) ?? new Date()) - (lastTime(a) ?? new Date()));

/**
 * Giriş yapan personelin görebildiği mesajlar. Sorgular firestore.rules /messages okuma kurallarıyla aynı olmalıdır:
 * kurucu hepsini, müdür kurucunun açtığı türü, diğerleri yalnızca yazdığını ve kendine yazılanı okur.
 */
export const useMessages = (months = 2) => {
  const { currentUser: { uid }, currentInstitution: { members }, isOwner, role, canView, allClasses, myClasses } = useAuth();
  const month = ['month', 'in', lastMonths(months)];
  const sees = members[uid].messaging?.sees || [];
  const classes = myClasses.slice(0, 30);

  const main = useFirestore('messages', { where: isOwner ? [month] : [['viewers', 'array-contains', uid], month] });
  let extra = null;
  if (isOwner) extra = { where: [['status', '==', 'pending']] };
  else if (role === 'manager' && sees.length) extra = { where: [['kind', 'in', sees], month] };
  const second = useFirestore('messages', extra);

  let urgent = null;
  if (!isOwner && (role === 'manager' || (canView('attendance') && allClasses))) urgent = { where: [['urgent', '==', true], ['day', 'in', lastDays(7)]] };
  else if (!isOwner && canView('attendance') && classes.length) {
    urgent = { where: [['urgent', '==', true], ['className', 'in', classes], ['day', 'in', lastDays(Math.min(7, Math.floor(30 / classes.length)))]] };
  }
  const third = useFirestore('messages', urgent);

  const messages = merge(main.data, second.data, third.data);
  const waiting = messages.filter((m) => awaits(m, uid, members));
  const received = messages.filter((m) => isReceived(m, uid) || m.urgent);
  return {
    messages, waiting, received,
    /** Bugün veya sonrası için gelmiş, bu kişinin henüz "Gördüm" demediği hazır bildirimler */
    alerts: messages.filter((m) => m.urgent && m.forDay >= today() && !trailOf(m).some((t) => t.action === 'seen' && t.uid === uid)),
    loading: main.loading || second.loading || third.loading,
    error: main.error || second.error || third.error,
    create: main.add, update: main.update, batch: main.batch, newId: main.newId
  };
};

/** Velinin yazdıkları, kendisine ve çocuğuna yazılanlar */
export const useParentMessages = (institutionId, uid, children, months = 2) => {
  const path = `institutions/${institutionId}/messages`;
  const month = ['month', 'in', lastMonths(Math.min(months, Math.floor(30 / Math.max(children.length, 1))))];
  const own = useLive(path, { where: [['viewers', 'array-contains', uid], month] });
  const kids = useLive(children.length ? path : null, { where: [['studentId', 'in', children], ['target', '==', 'student'], ['status', '==', 'delivered'], month] });
  return { messages: merge(own.data, kids.data), loading: own.loading || kids.loading, error: own.error || kids.error };
};

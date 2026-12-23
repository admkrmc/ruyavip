import { useAuth } from '../contexts/AuthContext';
import { useFirestore } from './useFirestore';
import { CLEANER_JOB, activeAreas, receivers } from '../utils/cleaning';
import { addDays, formatDateInput } from '../utils/dateHelpers';

const DAYS = 7;
const lastDays = (count) => Array.from({ length: count }, (_, i) => formatDateInput(addDays(new Date(), -i)));

/** Giriş yapan kişiye atanmış temizlik alanları */
export const useMyAreas = () => {
  const { currentUser, currentInstitution } = useAuth();
  const query = useFirestore('cleaningAreas', { where: [['people', 'array-contains', currentUser.uid]] });
  const areas = activeAreas(query.data, currentInstitution.classes);
  const isCleaner = currentInstitution.members[currentUser.uid].job === CLEANER_JOB;
  return { ...query, areas, isCleaner };
};

/** Giriş yapan kişiye giden temizlik bildirimleri (son günler, yeniden eskiye) */
export const useCleaningNotices = () => {
  const { currentUser, currentInstitution, canView, myClasses } = useAuth();
  const classes = myClasses.slice(0, 30);
  const enabled = canView('cleaning') || (canView('attendance') && classes.length > 0);

  let options = null;
  if (canView('cleaning')) options = { where: [['date', '>=', lastDays(DAYS).at(-1)]] };
  // Firestore bir sorguda en çok 30 birleşime izin verir (sınıf x gün)
  else if (enabled) options = { where: [['className', 'in', classes], ['date', 'in', lastDays(Math.min(DAYS, Math.floor(30 / classes.length)))]] };

  const { data } = useFirestore('cleaningLogs', options);
  const notices = data
    .filter((log) => log.createdAt && log.uid !== currentUser.uid
      && receivers(currentInstitution.members, log.className).some((m) => m.uid === currentUser.uid))
    .sort((a, b) => b.createdAt - a.createdAt);
  return { enabled, notices };
};

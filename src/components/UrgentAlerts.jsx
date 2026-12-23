import React from 'react';
import { BellRing } from 'lucide-react';
import { Button } from './ui/Button';
import { useAuth } from '../contexts/AuthContext';
import { useDialog } from '../hooks/useDialog';
import { serverTime } from '../services/firestore';
import { URGENT, seenPatch } from '../utils/messaging';
import { formatDate } from '../utils/dateHelpers';
import { today } from '../utils/helpers';

/** Velinin hazır bildirimleri: hangi sayfada olunursa olunsun, "Gördüm" denene kadar üstte durur. */
const UrgentAlerts = ({ alerts, update }) => {
  const { currentUser: { uid }, currentInstitution: { members } } = useAuth();
  const { run, dialog } = useDialog();
  return (
    <>
      {alerts.map((m) => (
        <div key={m.id} role="alert" className="mb-4 p-4 bg-orange-50 border border-orange-300 rounded-lg flex flex-wrap items-start gap-3">
          <BellRing className="shrink-0 text-orange-600" />
          <div className="flex-1 min-w-[200px] text-sm text-orange-950">
            <p className="font-semibold text-base">{m.studentName} ({m.className}): {URGENT[m.type]?.label}</p>
            <p className="break-words">{m.forDay === today() ? 'Bugün' : formatDate(m.forDay)} • {m.body} • {m.fromName} ({m.fromLabel}), {formatDate(m.createdAt || new Date(), 'time')}</p>
            {URGENT[m.type]?.caution && <p className="mt-1 font-medium">{URGENT[m.type].caution}</p>}
          </div>
          <Button size="sm" onClick={() => run(() => update(m.id, seenPatch(m, { uid, name: members[uid].name }, serverTime())))}>Gördüm</Button>
        </div>
      ))}
      {dialog}
    </>
  );
};

export default UrgentAlerts;

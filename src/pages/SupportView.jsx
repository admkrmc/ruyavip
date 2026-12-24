import React, { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { Eye } from 'lucide-react';
import { SupportProvider, useAuth } from '../contexts/AuthContext';
import SupportChat from '../components/SupportChat';
import { APP_NAME } from '../brand';
import { DataState } from '../components/ui/Page';
import { useLiveDoc } from '../hooks/useLive';
import { serverTime, update } from '../services/firestore';
import { formatDate } from '../utils/dateHelpers';
import { setViewOnly } from '../utils/viewOnly';
import Dashboard from './Dashboard';
import { School } from './ParentApp';

const Closed = () => (
  <div className="min-h-screen flex flex-col items-center justify-center gap-4 p-6 text-center">
    <p className="text-gray-700">Bu okul için açık bir destek izni yok. Süresi dolmuş veya kurucu kapatmış olabilir.</p>
    <Link to="/dashboard" className="font-semibold text-primary-600">Müşteri listesine dön</Link>
  </div>
);

const Screen = ({ institutionId, access }) => {
  const staff = access.kind === 'staff';
  const institution = useLiveDoc(staff ? 'institutions' : null, institutionId);
  const billing = useLiveDoc(staff ? 'billing' : null, institutionId);
  const [ready, setReady] = useState(false);

  // Kurucu ne zaman bakıldığını görür; ardından bu sekmede yazma kapanır.
  useEffect(() => {
    let alive = true;
    update('supportAccess', institutionId, { openedAt: serverTime() }).catch((err) => console.error(err))
      .finally(() => { if (alive) { setViewOnly(true); setReady(true); } });
    return () => { alive = false; setViewOnly(false); };
  }, [institutionId, access.uid]);

  if (!ready || institution.loading || billing.loading) return <DataState loading />;
  if (institution.error || billing.error) return <DataState error={institution.error || billing.error} />;
  if (!staff) return <main className="max-w-3xl mx-auto p-4"><School institutionId={institutionId} uid={access.uid} support /></main>;
  if (!institution.data?.members[access.uid]) return <DataState empty emptyText="Bu kişi artık okulun ekibinde değil." />;
  return (
    <SupportProvider institution={institution.data} billing={billing.data} uid={access.uid}>
      <Dashboard key={access.uid} />
    </SupportProvider>
  );
};

/** Firmanın destek görünümü: /destek/{kurum}. Yalnızca kurucunun izin verdiği süre boyunca açılır. */
const SupportView = () => {
  const { institutionId } = useParams();
  const { currentUser, loading, isFirm } = useAuth();
  const { data: access, loading: waiting } = useLiveDoc(isFirm ? 'supportAccess' : null, institutionId);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);

  if (loading) return <DataState loading />;
  if (!currentUser) return <Navigate to="/login" replace />;
  if (!isFirm) return <Navigate to="/dashboard" replace />;
  if (waiting) return <DataState loading />;
  const until = access?.until.toDate();
  if (!access || until <= now) return <Closed />;
  return (
    <>
      <div role="status" className="fixed bottom-0 inset-x-0 z-50 px-4 py-2 bg-orange-600 text-white text-sm flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
        <span className="flex items-center gap-2"><Eye size={16} /> Destek görünümü: {access.institutionName}, {access.name}. Yalnızca bakabilirsiniz. Bitiş {formatDate(until, 'datetime')}</span>
        <Link to="/dashboard" className="font-semibold underline">Çık</Link>
      </div>
      <SupportChat institutionId={institutionId} side="firm" uid={currentUser.uid} name={`${APP_NAME} Destek`} title={`${access.institutionName} ile yazışma`} />
      <Screen key={access.uid} institutionId={institutionId} access={access} />
    </>
  );
};

export default SupportView;

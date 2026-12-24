import React, { useEffect, useState } from 'react';
import SupportChat from './SupportChat';
import { APP_NAME } from '../brand';
import { useAuth } from '../contexts/AuthContext';
import { useLiveDoc } from '../hooks/useLive';

/** Kurucunun açtığı destek izni sürerken, hangi sayfada olursa olsun yazışma penceresini gösterir. */
const OwnerSupportChat = () => {
  const { currentUser: { uid }, currentInstitution: { id, members } } = useAuth();
  const { data: access } = useLiveDoc('supportAccess', id);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);
  if (!access || access.until.toDate() <= now) return null;
  return <SupportChat institutionId={id} side="school" uid={uid} name={members[uid].name} title={`${APP_NAME} Destek`} />;
};

export default OwnerSupportChat;

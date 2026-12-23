import * as service from '../services/firestore';
import { useAuth } from '../contexts/AuthContext';
import { useLiveDoc } from './useLive';
import { DEFAULT_PORTAL } from '../utils/portal';

/** Kurumun veli ekranı ayarı. saved: kurucu en az bir kez kaydetti mi */
export const usePortal = () => {
  const { currentInstitution: { id, name } } = useAuth();
  const { data, loading } = useLiveDoc(`institutions/${id}/portal`, 'config');
  const portal = { name, open: data?.open || DEFAULT_PORTAL.open, inbox: data?.inbox || '' };
  return {
    portal, loading, saved: !!data, savedName: data?.name,
    savePortal: (changes = {}) => service.set(`institutions/${id}/portal`, 'config', { ...portal, ...changes })
  };
};

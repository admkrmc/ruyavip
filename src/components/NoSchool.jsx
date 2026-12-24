import React from 'react';
import { useAuth } from '../contexts/AuthContext';
import { AuthLayout } from '../pages/Login';
import { Button } from './ui/Button';

/** Girişi olan ama hiçbir okula bağlı olmayan kişi. Okulu yalnızca firma açar. */
const NoSchool = () => {
  const { currentUser, signOut } = useAuth();
  return (
    <AuthLayout subtitle="Hesabınıza bağlı okul yok">
      <p className="mb-6 text-gray-700">{currentUser.email || 'Bu telefon'} için açık bir okul girişi bulunamadı. Size gönderilen davet bağlantısını açın veya okulunuzla görüşün.</p>
      <Button onClick={signOut} className="w-full">Çıkış Yap</Button>
    </AuthLayout>
  );
};

export default NoSchool;

import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { useAuth } from '../contexts/AuthContext';
import { getById } from '../services/firestore';
import { errorMessage } from '../utils/errors';
import InviteAccount from '../components/InviteAccount';
import { AuthLayout } from './Login';

/** Veli daveti: /veli-davet/{kurum}/{kod} */
const JoinParent = () => {
  const { institutionId, code } = useParams();
  const { loading, joinAsParent } = useAuth();
  const navigate = useNavigate();
  const [invite, setInvite] = useState(undefined); // undefined: yükleniyor, null: geçersiz
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getById(`institutions/${institutionId}/guardianInvites`, code)
      .then((data) => setInvite(data && data.expiresAt.toDate() > new Date() ? data : null))
      .catch((err) => setError(errorMessage(err)));
  }, [institutionId, code]);

  const join = async () => {
    setSaving(true);
    setError('');
    try {
      await joinAsParent(institutionId, code, invite);
      navigate('/veli', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  };

  const alert = error && <p role="alert" className="mb-4 p-4 bg-red-50 text-red-700 rounded-lg">{error}</p>;
  if (invite === null) {
    return (
      <AuthLayout subtitle="Davet geçerli değil">
        <p className="text-gray-700 mb-6">Bu davet kullanılmış, iptal edilmiş veya süresi dolmuş. Okuldan yeni bir bağlantı isteyin.</p>
        <Link to="/dashboard" className="font-semibold text-primary-600">Giriş sayfasına git</Link>
      </AuthLayout>
    );
  }
  if (!invite || loading) return <AuthLayout subtitle="Davetiniz açılıyor...">{alert}</AuthLayout>;

  return (
    <AuthLayout subtitle="Veli girişi">
      <p className="mb-6 text-gray-700">Merhaba {invite.name}, <strong>{invite.institutionName}</strong> sizi çocuğunuzun gününü takip etmeye davet etti.</p>
      <InviteAccount invite={invite}>
        {alert}
        <Button size="lg" loading={saving} onClick={join} className="w-full">Veli Ekranını Aç</Button>
      </InviteAccount>
    </AuthLayout>
  );
};

export default JoinParent;

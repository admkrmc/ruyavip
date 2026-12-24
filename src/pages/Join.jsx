import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { getById } from '../services/firestore';
import { Button } from '../components/ui/Button';
import InviteAccount from '../components/InviteAccount';
import { AuthLayout } from './Login';
import { ROLES } from '../utils/roles';
import { errorMessage } from '../utils/errors';

/** Davet bağlantısı: /davet/{kurum}/{kod} */
const Join = () => {
  const { institutionId, code } = useParams();
  const { loading, joinInstitution } = useAuth();
  const navigate = useNavigate();
  const [invite, setInvite] = useState(undefined); // undefined: yükleniyor, null: geçersiz
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getById(`institutions/${institutionId}/invites`, code)
      .then((data) => setInvite(data && data.expiresAt.toDate() > new Date() ? data : null))
      .catch((err) => setError(errorMessage(err)));
  }, [institutionId, code]);

  const join = async () => {
    setSaving(true);
    setError('');
    try {
      await joinInstitution(institutionId, code, invite);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  };

  const alert = error && <p role="alert" className="mb-4 p-4 bg-red-50 text-red-700 rounded-lg">{error}</p>;

  if (invite === null) {
    return (
      <AuthLayout subtitle="Davet geçerli değil">
        <p className="text-gray-700 mb-6">Bu davet kullanılmış, iptal edilmiş veya süresi dolmuş. Kurucunuzdan yeni bir bağlantı isteyin.</p>
        <Link to="/dashboard" className="font-semibold text-primary-600">Giriş sayfasına git</Link>
      </AuthLayout>
    );
  }
  if (!invite || loading) return <AuthLayout subtitle="Davetiniz açılıyor...">{alert}</AuthLayout>;

  const intro = (
    <p className="mb-6 text-gray-700">
      <strong>{invite.institutionName}</strong> sizi <strong>{(invite.job && invite.job !== 'Diğer' ? invite.job : ROLES[invite.role]).toLocaleLowerCase('tr')}</strong> olarak davet etti
      {invite.classes.length > 0 && ` (${invite.classes.join(', ')})`}.
    </p>
  );

  return (
    <AuthLayout subtitle="Kuruma katılın">
      {intro}
      <InviteAccount invite={invite}>
        {alert}
        <Button size="lg" loading={saving} onClick={join} className="w-full">Kuruma Katıl</Button>
      </InviteAccount>
    </AuthLayout>
  );
};

export default Join;

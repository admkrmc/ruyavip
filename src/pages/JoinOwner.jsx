import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ClassListEditor } from '../components/InstitutionForm';
import { Button } from '../components/ui/Button';
import { useAuth } from '../contexts/AuthContext';
import { getById } from '../services/firestore';
import { errorMessage } from '../utils/errors';
import InviteAccount from '../components/InviteAccount';
import { AuthLayout } from './Login';

/** Firmanın okulu kurucuya teslim bağlantısı: /kurucu-davet/{kod} */
const JoinOwner = () => {
  const { code } = useParams();
  const { loading, openPurchased } = useAuth();
  const navigate = useNavigate();
  const [invite, setInvite] = useState(undefined); // undefined: yükleniyor, null: geçersiz
  const [classes, setClasses] = useState([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getById('ownerInvites', code)
      .then((data) => setInvite(data && data.expiresAt.toDate() > new Date() ? data : null))
      .catch((err) => setError(errorMessage(err)));
  }, [code]);

  const open = async () => {
    setSaving(true);
    setError('');
    try {
      await openPurchased(code, invite, classes);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  };

  const alert = error && <p role="alert" className="mb-4 p-4 bg-red-50 text-red-700 rounded-lg">{error}</p>;
  if (invite === null) {
    return (
      <AuthLayout subtitle="Bağlantı geçerli değil">
        <p className="text-gray-700 mb-6">Bu bağlantı kullanılmış, iptal edilmiş veya süresi dolmuş. Okulunuzu daha önce açtıysanız giriş yapın, açmadıysanız bizden yeni bağlantı isteyin.</p>
        <Link to="/dashboard" className="font-semibold text-primary-600">Giriş sayfasına git</Link>
      </AuthLayout>
    );
  }
  if (!invite || loading) return <AuthLayout subtitle="Okulunuz hazırlanıyor...">{alert}</AuthLayout>;

  return (
    <AuthLayout subtitle={invite.institutionName}>
      <p className="mb-6 text-gray-700">Hoş geldiniz {invite.name}. Okulunuz kuruluma hazır.</p>
      <InviteAccount invite={invite}>
      <p className="mb-4 text-gray-700">Sınıflarınızı ekleyin. Sonra “Kurum Ayarları” sayfasından da ekleyebilirsiniz.</p>
      <ClassListEditor classes={classes} onChange={setClasses} />
      <div className="mt-6">
        {alert}
        <Button size="lg" loading={saving} onClick={open} className="w-full">Okulumu Aç</Button>
      </div>
      </InviteAccount>
    </AuthLayout>
  );
};

export default JoinOwner;

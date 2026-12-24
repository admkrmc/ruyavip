import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import PhoneCode from '../components/PhoneCode';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { useAuth } from '../contexts/AuthContext';
import { toE164 } from '../utils/helpers';
import { PHONE_CODE } from '../verification';
import { AuthLayout } from './Login';

/** Telefonu olmayan eski hesap telefonunu bağlar; şifresini ancak bundan sonra sıfırlayabilir. */
const AddPhone = () => {
  const { currentUser, loading, savePhone } = useAuth();
  const navigate = useNavigate();
  const [phone, setPhone] = useState('');
  const [chosen, setChosen] = useState('');
  const [error, setError] = useState('');
  if (loading) return <AuthLayout subtitle="Yükleniyor..." />;
  if (!PHONE_CODE || !currentUser?.email || (currentUser.phoneNumber && !chosen)) return <Navigate to="/dashboard" replace />;
  const next = (e) => {
    e.preventDefault();
    if (toE164(phone)) setChosen(toE164(phone));
    else setError('Geçerli bir cep telefonu yazın (05XX XXX XXXX).');
  };
  return (
    <AuthLayout subtitle="Telefonunuzu doğrulayın">
      {chosen ? <PhoneCode phone={chosen} onVerified={async () => { await savePhone(); navigate('/dashboard', { replace: true }); }} /> : (
        <form onSubmit={next} className="space-y-4">
          <p className="text-gray-700">Şifrenizi unutursanız yenisini bu telefona gelen kodla belirlersiniz.</p>
          <Input label="Cep telefonu" type="tel" autoComplete="tel" placeholder="0532 111 2233" value={phone} error={error} onChange={(e) => setPhone(e.target.value)} required />
          <Button type="submit" size="lg" className="w-full">Devam Et</Button>
        </form>
      )}
      <Link to="/dashboard" className="block mt-6 text-center text-sm font-semibold text-primary-600">Vazgeç</Link>
    </AuthLayout>
  );
};

export default AddPhone;

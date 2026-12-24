import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import PhoneCode from '../components/PhoneCode';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { useAuth } from '../contexts/AuthContext';
import { errorMessage } from '../utils/errors';
import { toE164 } from '../utils/helpers';
import { PHONE_CODE } from '../verification';
import { AuthLayout } from './Login';

/** Telefon onayı beklemedeyken: yeni şifre bağlantısı e-postaya gider */
const EmailReset = () => {
  const { sendResetEmail } = useAuth();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await sendResetEmail(email);
      setSent(true);
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  };
  return (
    <AuthLayout subtitle="Şifre sıfırlama">
      {error && <p role="alert" className="mb-4 p-3 bg-red-50 text-red-700 rounded-lg text-sm">{error}</p>}
      {sent ? <p className="p-3 bg-green-50 text-green-800 rounded-lg text-sm">{email} kayıtlıysa yeni şifre bağlantısı gönderildi. Gelen kutunuza ve gereksiz klasörüne bakın.</p> : (
        <form onSubmit={submit} className="space-y-4">
          <Input label="E-posta" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <Button type="submit" size="lg" loading={busy} className="w-full">Bağlantı Gönder</Button>
        </form>
      )}
      <Link to="/login" className="block mt-6 text-center text-sm font-semibold text-primary-600">Giriş sayfasına dön</Link>
    </AuthLayout>
  );
};

/** Şifre sıfırlama: kayıtlı e-posta ve telefon → SMS kodu → yeni şifre */
const PhoneReset = () => {
  const { currentUser, loading, isRegistered, confirmOwner, changePassword } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState('who'); // who, code, password
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (step === 'who' && !loading && currentUser) return <Navigate to="/dashboard" replace />;

  const attempt = (action) => async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  };
  const find = attempt(async () => {
    if (!toE164(phone) || !(await isRegistered(email, toE164(phone)))) {
      setError('Kayıtlı kullanıcı değil. E-posta ve telefon numaranızı kontrol edin. İlk kez girecekseniz size gönderilen davet bağlantısını açın.');
      return;
    }
    setStep('code');
  });
  const save = attempt(async () => {
    await changePassword(password);
    navigate('/dashboard', { replace: true });
  });

  return (
    <AuthLayout subtitle="Şifre sıfırlama">
      {error && <p role="alert" className="mb-4 p-3 bg-red-50 text-red-700 rounded-lg text-sm">{error}</p>}
      {step === 'who' && (
        <form onSubmit={find} className="space-y-4">
          <Input label="E-posta" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <Input label="Cep telefonu" type="tel" autoComplete="tel" placeholder="0532 111 2233" value={phone} onChange={(e) => setPhone(e.target.value)} required />
          <Button type="submit" size="lg" loading={busy} className="w-full">Devam Et</Button>
        </form>
      )}
      {step === 'code' && <PhoneCode phone={toE164(phone)} onVerified={async () => { await confirmOwner(email); setStep('password'); }} />}
      {step === 'password' && (
        <form onSubmit={save} className="space-y-4">
          <Input label="Yeni şifre (en az 6 karakter)" type="password" minLength={6} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          <Button type="submit" size="lg" loading={busy} className="w-full">Şifremi Değiştir</Button>
        </form>
      )}
      <Link to="/login" className="block mt-6 text-center text-sm font-semibold text-primary-600">Giriş sayfasına dön</Link>
    </AuthLayout>
  );
};

const ResetPassword = () => (PHONE_CODE ? <PhoneReset /> : <EmailReset />);

export default ResetPassword;

import React, { useState } from 'react';
import PhoneCode from './PhoneCode';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { useAuth } from '../contexts/AuthContext';
import { AuthForm } from '../pages/Login';
import { errorMessage } from '../utils/errors';

const PasswordForm = ({ invite }) => {
  const { finishAccount } = useAuth();
  const [name, setName] = useState(invite.name || '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await finishAccount({ name, email: invite.email, password });
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="p-3 bg-green-50 text-green-800 rounded-lg text-sm">Telefonunuz doğrulandı. Şimdi şifrenizi belirleyin.</p>
      {error && <p role="alert" className="p-3 bg-red-50 text-red-700 rounded-lg text-sm">{error}</p>}
      <Input label="Ad Soyad" autoComplete="name" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} required />
      <Input label="E-posta" type="email" autoComplete="username" value={invite.email} readOnly />
      <Input label="Şifre (en az 6 karakter)" type="password" minLength={6} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      <Button type="submit" size="lg" loading={busy} className="w-full">Şifremi Oluştur</Button>
    </form>
  );
};

/**
 * Davetli kişinin hesabı: önce telefona kod, sonra şifre. Davetteki e-posta ve telefonla
 * doğrulanmış hesap hazır olunca children gösterilir; aynı şartı firestore.rules da arar.
 */
const InviteAccount = ({ invite, children }) => {
  const { currentUser: user, savePhone, signOut } = useAuth();
  const [hasAccount, setHasAccount] = useState(false);

  if (!invite.phone) return <p className="text-gray-700">Bu davette telefon numarası yok. Yeni bir davet isteyin.</p>;
  if (!user) {
    return (
      <>
        {hasAccount ? <AuthForm email={invite.email} /> : <PhoneCode phone={invite.phone} />}
        <button type="button" onClick={() => setHasAccount(!hasAccount)} className="mt-6 w-full text-center text-sm font-semibold text-primary-600">
          {hasAccount ? 'Hesabım yok, oluşturayım' : 'Bu e-posta ile hesabım var, giriş yapayım'}
        </button>
      </>
    );
  }
  const otherEmail = user.email && user.email.toLowerCase() !== invite.email;
  const otherPhone = user.phoneNumber && user.phoneNumber !== invite.phone;
  if (otherEmail || otherPhone) {
    return (
      <>
        <p className="mb-6 text-gray-700">{otherEmail
          ? `Davet ${invite.email} adresine gönderildi, bu telefonda ${user.email} hesabı açık.`
          : 'Hesabınıza davettekinden farklı bir telefon bağlı.'} Doğru hesapla girin veya sizi davet eden kişiden bilgilerinizi düzeltip yeni davet göndermesini isteyin.</p>
        <Button onClick={signOut} className="w-full">Çıkış Yap</Button>
      </>
    );
  }
  if (!user.email) return <PasswordForm invite={invite} />;
  if (!user.phoneNumber) return <PhoneCode phone={invite.phone} onVerified={savePhone} />;
  return children;
};

export default InviteAccount;

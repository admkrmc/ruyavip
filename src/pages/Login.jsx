import React, { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { LogIn, AlertCircle } from 'lucide-react';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { errorMessage } from '../utils/errors';
import { APP_NAME } from '../brand';
import { TRIAL_DAYS } from '../utils/billing';

/** Giriş ve kayıt formu. invite verilirse e-posta davetteki adrese sabitlenir. */
export const AuthForm = ({ isNew, invite }) => {
  const { signIn, register, resetPassword } = useAuth();
  const [name, setName] = useState(invite?.name || '');
  const [email, setEmail] = useState(invite?.email || '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);

  const attempt = async (action) => {
    setError('');
    setInfo('');
    setLoading(true);
    try {
      await action();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    attempt(() => (isNew ? register(name, email, password) : signIn(email, password)));
  };

  const handleReset = () => {
    if (!email.trim()) {
      setError('Önce e-posta adresinizi yazın.');
      return;
    }
    attempt(async () => {
      await resetPassword(email);
      setInfo('Bu adres kayıtlıysa şifre yenileme bağlantısı gönderildi.');
    });
  };

  return (
    <>
      {error && (
        <div role="alert" className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg flex items-center gap-2 text-red-700">
          <AlertCircle className="w-5 h-5 shrink-0" /> {error}
        </div>
      )}
      {info && <p role="status" className="mb-4 p-4 bg-green-50 border border-green-200 rounded-lg text-green-700">{info}</p>}

      <form onSubmit={handleSubmit} className="space-y-4">
        {isNew && <Input label="Ad Soyad" autoComplete="name" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} required />}
        <Input label="E-posta" type="email" autoComplete="username" value={email} readOnly={!!invite} onChange={(e) => setEmail(e.target.value)} required />
        <Input label="Şifre" type="password" minLength={isNew ? 6 : undefined} autoComplete={isNew ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} required />
        <Button type="submit" size="lg" loading={loading} className="w-full">{isNew ? 'Hesap Oluştur' : 'Giriş Yap'}</Button>
      </form>

      {!isNew && (
        <button type="button" onClick={handleReset} disabled={loading} className="mt-6 w-full text-center text-sm text-purple-600 hover:text-purple-700">
          Şifremi unuttum
        </button>
      )}
    </>
  );
};

export const AuthLayout = ({ subtitle, children }) => (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-purple-600 via-pink-500 to-orange-400">
      <div className="bg-white rounded-2xl shadow-2xl p-8 w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-block bg-gradient-to-r from-purple-600 to-pink-600 p-3 rounded-full mb-4">
            <LogIn className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-3xl font-bold bg-gradient-to-r from-purple-600 to-pink-600 bg-clip-text text-transparent">{APP_NAME}</h1>
          <p className="text-gray-600 mt-2">{subtitle}</p>
        </div>

        {children}
      </div>
    </div>
);

const Login = ({ isNew }) => {
  const { currentUser } = useAuth();
  if (currentUser) return <Navigate to="/dashboard" replace />;
  return (
    <AuthLayout subtitle={isNew ? `${TRIAL_DAYS} gün ücretsiz deneyin, kart gerekmez` : 'Anaokulu Yönetim Sistemi'}>
      <AuthForm isNew={isNew} />
      <p className="mt-6 pt-6 border-t border-gray-200 text-center text-sm text-gray-600">
        {isNew ? 'Hesabınız var mı? ' : 'Kurumunuz henüz kayıtlı değil mi? '}
        <Link to={isNew ? '/login' : '/kayit'} className="font-semibold text-purple-600">{isNew ? 'Giriş yapın' : 'Ücretsiz deneyin'}</Link>
      </p>
    </AuthLayout>
  );
};

export default Login;

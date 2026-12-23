import React, { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { AlertCircle } from 'lucide-react';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { errorMessage } from '../utils/errors';
import { BrandName } from '../components/ui/BrandName';
import { APP_MEANING, APP_SLOGAN } from '../brand';
import logo from '../assets/logo.svg';
import cover from '../assets/cover.svg';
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
        <button type="button" onClick={handleReset} disabled={loading} className="mt-6 w-full text-center text-sm text-primary-600 hover:text-primary-700">
          Şifremi unuttum
        </button>
      )}
    </>
  );
};

export const AuthLayout = ({ subtitle, children }) => (
  <div className="min-h-screen lg:grid lg:grid-cols-2 bg-primary-50">
    <div className="hidden lg:block relative overflow-hidden bg-primary-900">
      <img src={cover} alt="" className="absolute inset-0 w-full h-full object-cover" />
      <div className="relative p-12 text-white">
        <p className="text-5xl font-bold"><BrandName onDark /></p>
        <p className="mt-3 text-2xl font-medium">{APP_MEANING}</p>
        <p className="mt-1 text-lg text-primary-100">{APP_SLOGAN}</p>
      </div>
    </div>
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl p-8 w-full max-w-md">
        <div className="text-center mb-8">
          <img src={logo} alt="" className="w-28 h-28 mx-auto mb-4" />
          <h1 className="text-3xl font-bold text-primary-800"><BrandName /></h1>
          <p className="text-gray-600 mt-2">{subtitle}</p>
        </div>

        {children}
      </div>
    </div>
  </div>
);

const Login = ({ isNew }) => {
  const { currentUser } = useAuth();
  if (currentUser) return <Navigate to="/dashboard" replace />;
  return (
    <AuthLayout subtitle={isNew ? `${TRIAL_DAYS} gün ücretsiz deneyin, kart gerekmez` : APP_MEANING}>
      <AuthForm isNew={isNew} />
      <p className="mt-6 pt-6 border-t border-gray-200 text-center text-sm text-gray-600">
        {isNew ? 'Hesabınız var mı? ' : 'Kurumunuz henüz kayıtlı değil mi? '}
        <Link to={isNew ? '/login' : '/kayit'} className="font-semibold text-primary-600">{isNew ? 'Giriş yapın' : 'Ücretsiz deneyin'}</Link>
      </p>
    </AuthLayout>
  );
};

export default Login;

import React, { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { AlertCircle } from 'lucide-react';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { errorMessage } from '../utils/errors';
import { PHONE_CODE } from '../verification';
import { BrandName } from '../components/ui/BrandName';
import { APP_MEANING, APP_SLOGAN } from '../brand';
import logo from '../assets/logo.svg';
import cover from '../assets/cover.svg';

/** Giriş formu. email verilirse (davet) adres sabittir. */
export const AuthForm = ({ email: fixed }) => {
  const { signIn } = useAuth();
  const [email, setEmail] = useState(fixed || '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await signIn(email, password);
    } catch (err) {
      setError(errorMessage(err));
    }
    setLoading(false);
  };

  return (
    <>
      {error && (
        <div role="alert" className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg flex items-center gap-2 text-red-700">
          <AlertCircle className="w-5 h-5 shrink-0" /> {error}
        </div>
      )}
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input label="E-posta" type="email" autoComplete="username" value={email} readOnly={!!fixed} onChange={(e) => setEmail(e.target.value)} required />
        <Input label="Şifre" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        <Button type="submit" size="lg" loading={loading} className="w-full">Giriş Yap</Button>
      </form>
      <Link to="/sifre" className="block mt-6 text-center text-sm text-primary-600 hover:text-primary-700">Şifremi unuttum</Link>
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

const Login = () => {
  const { currentUser } = useAuth();
  if (currentUser) return <Navigate to="/dashboard" replace />;
  return (
    <AuthLayout subtitle={APP_MEANING}>
      <AuthForm />
      <p className="mt-6 pt-6 border-t border-gray-200 text-center text-sm text-gray-600">İlk kez mi giriyorsunuz? Size gönderilen davet bağlantısını açın, {PHONE_CODE ? 'telefonunuza gelen kodla şifrenizi' : 'şifrenizi'} oluşturun.</p>
    </AuthLayout>
  );
};

export default Login;

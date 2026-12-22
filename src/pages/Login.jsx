import React, { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { LogIn, AlertCircle } from 'lucide-react';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { errorMessage } from '../utils/errors';

const Login = () => {
  const { currentUser, signIn, resetPassword } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);

  if (currentUser) return <Navigate to="/dashboard" replace />;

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
    attempt(() => signIn(email, password));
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
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-purple-600 via-pink-500 to-orange-400">
      <div className="bg-white rounded-2xl shadow-2xl p-8 w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-block bg-gradient-to-r from-purple-600 to-pink-600 p-3 rounded-full mb-4">
            <LogIn className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-3xl font-bold bg-gradient-to-r from-purple-600 to-pink-600 bg-clip-text text-transparent">Rüya VİP</h1>
          <p className="text-gray-600 mt-2">Anaokulu Yönetim Sistemi</p>
        </div>

        {error && (
          <div role="alert" className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg flex items-center gap-2 text-red-700">
            <AlertCircle className="w-5 h-5 shrink-0" /> {error}
          </div>
        )}
        {info && <p role="status" className="mb-4 p-4 bg-green-50 border border-green-200 rounded-lg text-green-700">{info}</p>}

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input label="E-posta" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <Input label="Şifre" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          <Button type="submit" size="lg" loading={loading} className="w-full">Giriş Yap</Button>
        </form>

        <button type="button" onClick={handleReset} disabled={loading} className="mt-6 w-full text-center text-sm text-purple-600 hover:text-purple-700">
          Şifremi unuttum
        </button>
      </div>
    </div>
  );
};

export default Login;

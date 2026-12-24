import React, { useEffect, useRef, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { useAuth } from '../contexts/AuthContext';
import { errorMessage } from '../utils/errors';
import { maskPhone } from '../utils/helpers';

const WAIT = 60; // yeniden gönderme için saniye

/**
 * Telefona 6 haneli kod gönderir ve doğrular. Doğru kodla kişi o telefonun hesabına girer;
 * zaten girişliyse telefon hesabına bağlanır. phone: +90...
 */
const PhoneCode = ({ phone, onVerified }) => {
  const { sendCode } = useAuth();
  const box = useRef(null);
  const [confirmation, setConfirmation] = useState(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState(0);

  useEffect(() => {
    if (!left) return undefined;
    const timer = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]);

  const attempt = async (action) => {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (err) {
      if (!err.userMessage) console.error(err);
      setError(errorMessage(err));
    }
    setBusy(false);
  };
  const send = () => attempt(async () => {
    setConfirmation(await sendCode(phone, box.current));
    setCode('');
    setLeft(WAIT);
  });
  const check = (e) => {
    e.preventDefault();
    attempt(async () => {
      await confirmation.confirm(code);
      await onVerified?.();
    });
  };

  return (
    <div className="space-y-4">
      {error && <p role="alert" className="p-3 bg-red-50 text-red-700 rounded-lg text-sm">{error}</p>}
      {!confirmation ? (
        <>
          <p className="flex gap-2 text-gray-700"><ShieldCheck className="shrink-0 text-primary-600" /> Önce sizi tanıyalım. {maskPhone(phone)} numaralı telefona 6 haneli bir kod göndereceğiz.</p>
          <Button size="lg" loading={busy} onClick={send} className="w-full">Kodu Gönder</Button>
        </>
      ) : (
        <form onSubmit={check} className="space-y-4">
          <Input label={`${maskPhone(phone)} numarasına gelen kod`} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} required />
          <Button type="submit" size="lg" loading={busy} disabled={code.length !== 6} className="w-full">Kodu Onayla</Button>
          <button type="button" onClick={send} disabled={left > 0 || busy} className="w-full text-center text-sm font-semibold text-primary-600 disabled:text-gray-400">
            {left > 0 ? `Yeni kod için ${left} saniye bekleyin` : 'Kodu yeniden gönder'}
          </button>
        </form>
      )}
      <div ref={box} />
    </div>
  );
};

export default PhoneCode;

import React, { useState } from 'react';
import { Building2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { Input } from './ui/Input';
import { Button } from './ui/Button';
import { ClassListEditor } from './InstitutionForm';
import { TRIAL_DAYS, TRIAL_SEATS } from '../utils/billing';
import { errorMessage } from '../utils/errors';

/** İlk girişte, henüz kurumu olmayan yöneticiye gösterilir. */
const InstitutionSetup = () => {
  const { createInstitution, currentUser, signOut } = useAuth();
  const [name, setName] = useState('');
  const [classes, setClasses] = useState([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Kurum adını yazın.');
      return;
    }
    setSaving(true);
    try {
      await createInstitution({ name, classes });
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gray-50">
      <form onSubmit={handleSubmit} noValidate className="bg-white rounded-2xl shadow-lg p-8 w-full max-w-lg space-y-6">
        <div>
          <Building2 className="w-10 h-10 text-purple-600 mb-3" />
          <h1 className="text-2xl font-bold text-gray-800">Kurumunuzu oluşturun</h1>
          <p className="text-gray-600 mt-1">{currentUser.email} hesabına bağlı bir kurum yok. {TRIAL_DAYS} gün boyunca {TRIAL_SEATS} öğrenciye kadar ücretsiz deneyin, kart gerekmez.</p>
          <p className="text-gray-600 mt-2">Bir kurumda çalışıyorsanız kurum açmayın; müdürünüzün gönderdiği davet bağlantısını açın.</p>
        </div>
        <Input label="Kurum adı" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} placeholder="Örn: Rüya Anaokulu" required />
        <ClassListEditor classes={classes} onChange={setClasses} />
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-between gap-3">
          <Button variant="ghost" onClick={signOut}>Çıkış Yap</Button>
          <Button type="submit" loading={saving}>Kurumu Oluştur</Button>
        </div>
      </form>
    </div>
  );
};

export default InstitutionSetup;

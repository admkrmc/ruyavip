import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useFirestore } from '../hooks/useFirestore';
import { useDialog } from '../hooks/useDialog';
import { Card } from './ui/Card';
import { Input } from './ui/Input';
import { Button } from './ui/Button';
import { PageHeader } from './ui/Page';
import { ClassListEditor } from './InstitutionForm';
import SupportAccess from './SupportAccess';

const Settings = () => {
  const { currentInstitution, updateInstitution, isOwner, canView, allClasses, support } = useAuth();
  const { data: students, loading } = useFirestore('students');
  const { notify, run, dialog } = useDialog();
  const [name, setName] = useState(currentInstitution.name);

  const save = (data, message) => run(async () => {
    await updateInstitution(currentInstitution.id, data);
    if (message) notify('Kaydedildi', message);
  });

  const canRemove = (className) => {
    if (!canView('students') || !allClasses) return 'Sınıf silmek için tüm öğrencileri görme yetkisi gerekir.';
    if (loading) return 'Öğrenciler yükleniyor, biraz sonra tekrar deneyin.';
    const count = students.filter((s) => s.className === className).length;
    return count > 0 && `${className} sınıfında ${count} öğrenci var. Önce öğrencileri başka sınıfa alın.`;
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader title="Kurum Ayarları" description="Kurum adı ve sınıflar" />

      <Card>
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => { e.preventDefault(); if (name.trim()) save({ name: name.trim() }, 'Kurum adı güncellendi.'); }}
        >
          <Input label="Kurum adı" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} className="flex-1 min-w-[200px]" />
          <Button type="submit" disabled={!name.trim() || name.trim() === currentInstitution.name}>Kaydet</Button>
        </form>
      </Card>

      <Card>
        <h3 className="font-semibold text-gray-800 mb-1">Sınıflar</h3>
        <p className="text-sm text-gray-500 mb-4">Değişiklikler hemen kaydedilir.</p>
        <ClassListEditor classes={currentInstitution.classes} onChange={(classes) => save({ classes })} canRemove={canRemove} />
      </Card>

      {isOwner && !support && <SupportAccess />}

      {dialog}
    </div>
  );
};

export default Settings;

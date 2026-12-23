import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { Input } from './ui/Input';
import { Button } from './ui/Button';

/** Sınıf listesi düzenleyici. canRemove(ad) hata metni dönerse silme engellenir. */
export const ClassListEditor = ({ classes, onChange, canRemove }) => {
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  const add = () => {
    const value = name.trim();
    if (!value) return;
    if (classes.some((c) => c.toLocaleLowerCase('tr') === value.toLocaleLowerCase('tr'))) {
      setError('Bu sınıf zaten var.');
      return;
    }
    onChange([...classes, value]);
    setName('');
    setError('');
  };

  const remove = (item) => {
    const problem = canRemove?.(item);
    setError(problem || '');
    if (!problem) onChange(classes.filter((c) => c !== item));
  };

  return (
    <div>
      <div className="flex items-end gap-2">
        <Input
          label="Sınıf ekle" value={name} placeholder="Örn: Papatyalar"
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
        />
        <Button variant="outline" icon={Plus} onClick={add}>Ekle</Button>
      </div>
      {error && <p role="alert" className="mt-1 text-sm text-red-600">{error}</p>}
      <div className="flex flex-wrap gap-2 mt-3">
        {classes.map((c) => (
          <span key={c} className="inline-flex items-center gap-1 pl-3 pr-1 py-1 bg-primary-100 text-primary-700 rounded-full text-sm font-medium">
            {c}
            <button type="button" aria-label={`${c} sınıfını sil`} onClick={() => remove(c)} className="p-1 rounded-full hover:bg-primary-200"><X size={14} /></button>
          </span>
        ))}
      </div>
    </div>
  );
};

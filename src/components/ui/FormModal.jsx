import React, { useState } from 'react';
import { Modal } from './Modal';
import { Button } from './Button';
import { errorMessage } from '../../utils/errors';

/** onSubmit "false" dönerse (doğrulama hatası) pencere açık kalır. */
export const FormModal = ({ isOpen, onClose, onSubmit, title, submitText = 'Kaydet', size = 'lg', children }) => {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const close = () => { setError(''); onClose(); };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      if (await onSubmit() !== false) close();
    } catch (err) {
      if (!err.userMessage) console.error(err);
      setError(err.userMessage || errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={close} title={title} size={size} closeOnBackdrop={false}>
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {children}
        {error && <p role="alert" className="p-3 bg-red-50 text-red-700 rounded-lg text-sm">{error}</p>}
        <div className="flex justify-end gap-3 pt-4 border-t">
          <Button variant="outline" onClick={close}>İptal</Button>
          <Button type="submit" loading={saving}>{submitText}</Button>
        </div>
      </form>
    </Modal>
  );
};

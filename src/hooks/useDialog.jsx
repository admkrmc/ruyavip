import { useState } from 'react';
import { ConfirmationModal } from '../components/ui/ConfirmationModal';
import { errorMessage } from '../utils/errors';

/** Onay ve bilgi pencereleri: { confirm, notify, run, dialog } */
export const useDialog = () => {
  const [state, setState] = useState(null);

  const notify = (title, message, type = 'success') =>
    setState({ title, message, type, confirmText: 'Tamam', showCancel: false });

  /** Yazma işlemini çalıştırır, hata olursa kullanıcıya gösterir. */
  const run = async (action) => {
    try {
      await action();
      return true;
    } catch (err) {
      console.error(err);
      notify('İşlem tamamlanamadı', errorMessage(err), 'danger');
      return false;
    }
  };

  const confirm = ({ action, ...options }) =>
    setState({ type: 'danger', confirmText: 'Evet, Sil', ...options, onConfirm: () => run(action) });

  const dialog = <ConfirmationModal isOpen={!!state} {...state} onClose={() => setState(null)} />;

  return { confirm, notify, run, dialog };
};

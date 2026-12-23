import { lazy } from 'react';

const RETRY_DELAYS = [500, 1500, 3000];
const RELOAD_KEY = 'lazyPageReload';
const RELOAD_GAP = 60000;

const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

const load = async (importPage) => {
  for (const delay of RETRY_DELAYS) {
    try {
      return await importPage();
    } catch {
      await wait(delay);
    }
  }
  try {
    return await importPage();
  } catch (err) {
    // Yeni sürüm yayınlanınca eski dosya adları kaybolur; sayfa bir kez yenilenir.
    const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0);
    if (!navigator.onLine || Date.now() - last < RELOAD_GAP) throw err;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
    window.location.reload();
    return new Promise(() => {}); // yenilenene kadar yükleniyor görünür
  }
};

/** React.lazy gibi, ama bağlantı anlık koparsa tekrar dener. */
export const lazyPage = (importPage) => lazy(() => load(importPage));

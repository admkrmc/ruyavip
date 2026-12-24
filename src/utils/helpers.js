import { formatDateInput } from './dateHelpers';
import { VIEW_ONLY_TEXT, isViewOnly } from './viewOnly';

const blocked = () => {
  if (isViewOnly()) window.alert(VIEW_ONLY_TEXT);
  return isViewOnly();
};

/** Bugünün yerel tarihi (toISOString gece yarısından sonra önceki günü verir) */
export const today = () => formatDateInput(new Date());
export const nowTime = () => new Date().toTimeString().slice(0, 5);

/** Türkçe büyük/küçük harfe uygun arama (İ/i, I/ı) */
export const matches = (term, ...values) => {
  const needle = term.trim().toLocaleLowerCase('tr');
  return !needle || values.some((v) => String(v ?? '').toLocaleLowerCase('tr').includes(needle));
};

export const byName = (a, b) => (a.name || '').localeCompare(b.name || '', 'tr');
export const money = (n) => `₺${Number(n || 0).toLocaleString('tr-TR')}`;
export const toOptions = (list) => list.map((x) => ({ value: x, label: x }));

/** Telefonu karşılaştırma ve WhatsApp için 905XXXXXXXXX biçimine getirir */
export const normalizePhone = (phone) => {
  const digits = String(phone || '').replace(/\D/g, '').replace(/^(90|0)/, '');
  return digits.length === 10 ? `90${digits}` : '';
};

/** SMS için uluslararası biçim: +905XXXXXXXXX. Cep telefonu değilse boş döner. */
export const toE164 = (phone) => {
  const digits = normalizePhone(phone);
  return digits.startsWith('905') ? `+${digits}` : '';
};
/** Ekranda tamamı görünmesin: 05•• ••• 22 33 */
export const maskPhone = (phone) => `05•• ••• ${phone.slice(-4, -2)} ${phone.slice(-2)}`;

/** Kayıt anahtarı: e-posta ve telefonun ikisini de bilmeyen kişi kimin kayıtlı olduğunu öğrenemez (firestore.rules ile aynı). */
export const contactKey = async (email, phone) => {
  const bytes = new TextEncoder().encode(`${email.trim().toLowerCase()}|${phone}`);
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
};

/** Mesajı hazır yazılmış olarak WhatsApp'ta açar; göndermeyi kullanıcı yapar. */
export const openWhatsApp = (phone, text = '') => {
  if (blocked()) return;
  window.open(`https://wa.me/${normalizePhone(phone)}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
};

const csvCell = (value) => {
  let s = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // Excel formül olarak çalıştırmasın
  return `"${s.replace(/"/g, '""')}"`;
};

/** Türkçe Excel'in doğrudan açtığı CSV (BOM + noktalı virgül) */
export const downloadCsv = (filename, headers, rows) => {
  if (blocked()) return;
  const csv = [headers, ...rows].map((r) => r.map(csvCell).join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filename}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/** Durum kayıtta tutulmaz, tarihten hesaplanır; böylece gecikme kendiliğinden görünür. */
export const paymentStatus = (payment, date = today()) => {
  if (payment.paid) return 'paid';
  if (payment.dueDate < date) return 'overdue';
  return payment.dueDate.slice(0, 7) <= date.slice(0, 7) ? 'pending' : 'scheduled';
};
export const sumAmount = (list) => list.reduce((sum, p) => sum + p.amount, 0);

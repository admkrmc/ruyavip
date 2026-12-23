/** Veli ekranı ayarı: institutions/{id}/portal/config. Bölüm adları firestore.rules ile aynıdır. */
export const SECTIONS = [
  { id: 'attendance', label: 'Yoklama', hint: 'Geliş, gidiş ve yoklama notu', on: true },
  { id: 'dailyReports', label: 'Günlük Rapor', hint: 'Yemek, uyku, sağlık ve günlük not; kaydedildiği anda görünür', on: true },
  { id: 'announcements', label: 'Duyurular', hint: '“Tüm Veliler” veya çocuğun sınıfı için olanlar', on: true },
  { id: 'foodMenus', label: 'Yemek Menüsü', hint: 'Haftalık menü', on: true },
  { id: 'messages', label: 'Mesaj Yazma', hint: 'Hazır bildirimler bu ayardan bağımsız her zaman açıktır', on: true },
  { id: 'payments', label: 'Ödemeler', hint: 'Yalnızca kendi çocuğunun aidatları ve notları', on: false }
];
export const DEFAULT_PORTAL = { open: Object.fromEntries(SECTIONS.map((s) => [s.id, s.on])), inbox: '' };
export const RELATIONS = ['Anne', 'Baba', 'Büyükanne', 'Büyükbaba', 'Vasi', 'Diğer'];

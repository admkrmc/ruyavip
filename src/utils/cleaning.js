import { CLEANER_JOB, allows, memberAccess } from './permissions.js';

export { CLEANER_JOB };
/** Butik okulda tek onayla yürütülen, tüm okulu kapsayan alan */
export const GENERAL_AREA = 'Genel temizlik';
/** Butik okullar için sade hazır liste */
export const SIMPLE_AREAS = [GENERAL_AREA, 'Mutfak ve yemek alanı', 'Tuvaletler', 'Uyku odası', 'Oyun alanı', 'Bahçe'];
/** Kurucunun işaretleyerek ekleyebileceği kapsamlı ortak alanlar: [grup, alanlar]. Listede olmayan elle eklenir. */
export const COMMON_AREAS = [
  ['Giriş ve koridorlar', ['Giriş ve danışma', 'Ana koridor', '1. kat koridoru', '2. kat koridoru', 'Merdivenler', 'Asansör', 'Vestiyer ve ayakkabılık', 'Veli bekleme alanı']],
  ['Uyku odası', ['Uyku odası yatak ve nevresim bakımı']],
  ['Oyun ve etkinlik', ['Oyun odası', 'Oyuncak temizliği', 'Top havuzu', 'Spor ve jimnastik salonu', 'Atölye (resim, seramik)', 'Müzik ve drama odası', 'Kütüphane', 'Çok amaçlı salon']],
  ['Bahçe ve dış alan', ['Bahçe', 'Bahçe oyun parkı', 'Kum havuzu', 'Yüzme havuzu', 'Teras', 'Otopark ve dış giriş']],
  ['Mutfak ve yemek', ['Mutfak', 'Yemekhane', 'Erzak deposu']],
  ['Tuvalet ve hijyen', ['Çocuk tuvaletleri', 'Personel tuvaletleri', 'Bez değiştirme alanı', 'Çamaşırhane', 'Çöp alanı']],
  ['İdari ve diğer', ['Müdür odası', 'Öğretmenler odası', 'Revir', 'Rehberlik odası', 'Toplantı odası', 'Depo', 'Servis araçları', 'Camlar']]
];

export const memberList = (members) => Object.entries(members).map(([uid, m]) => ({ uid, ...m }));

/**
 * Bildirimi alacak kişiler. className boşsa ortak alandır.
 * Ortak alan: kurucu ve müdür. Sınıf: o sınıfın öğretmeni; yoksa tüm sınıflardan sorumlu
 * öğretmen; o da yoksa bildirim kaybolmasın diye kurucu ve müdür.
 */
export const receivers = (members, className) => {
  const people = memberList(members);
  if (className) {
    const teachers = people.filter((m) => m.role === 'teacher' && allows(memberAccess(m), 'attendance'));
    const own = teachers.filter((m) => !memberAccess(m).allClasses && m.classes.includes(className));
    if (own.length) return own;
    const general = teachers.filter((m) => memberAccess(m).allClasses);
    if (general.length) return general;
  }
  return people.filter((m) => m.role !== 'teacher' && allows(memberAccess(m), 'cleaning'));
};

/** Kurumdan silinmiş sınıfın alanı artık gösterilmez */
export const activeAreas = (areas, classes) => areas.filter((a) => !a.className || classes.includes(a.className));

/** Sınıf başına tek alan kaydı olsun diye kimlik sınıf adından üretilir */
export const classAreaId = (className) => `sinif-${encodeURIComponent(className)}`;

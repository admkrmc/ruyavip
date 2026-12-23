/**
 * Yetki modeli. Asıl denetim firestore.rules içindedir; modül adları ve
 * LEGACY varsayılanları orada da aynıdır, birini değiştirince diğerini de değiştirin.
 *
 * Üye kaydı: { role, job, allClasses, classes, perms: { modül: 'none' | 'view' | 'edit' } }
 */
export const LEVELS = { none: 'Kapalı', view: 'Görür', edit: 'Değiştirir' };
const RANK = { none: 0, view: 1, edit: 2 };
const atLeast = (level, min) => RANK[level || 'none'] >= RANK[min];

/** risk: göreve göre fazladan açıldığında kurucuya gösterilen uyarı */
export const MODULES = [
  { id: 'students', label: 'Öğrenciler', hint: 'Öğrenci kartı: veli telefonu, adres, alerji ve notlar', levels: ['none', 'view', 'edit'],
    risk: { view: 'Çocukların veli telefonunu, adresini ve özel notlarını görecek.', edit: 'Öğrenci kayıtlarını değiştirebilecek ve silebilecek.' } },
  { id: 'allergies', label: 'Alerji Listesi', hint: 'Yalnızca çocuğun adı, sınıfı ve alerjisi', levels: ['none', 'view'],
    risk: { view: 'Çocukların sağlık bilgisini (alerji) görecek.' } },
  { id: 'attendance', label: 'Yoklama', hint: 'Günlük geliş ve gidiş', levels: ['none', 'view', 'edit'],
    risk: { view: 'Hangi çocuğun okulda olduğunu görecek.', edit: 'Yoklamayı değiştirebilecek.' } },
  { id: 'dailyReports', label: 'Günlük Raporlar', hint: 'Yemek, uyku, sağlık ve etkinlik notları', levels: ['none', 'view', 'edit'],
    risk: { view: 'Çocukların sağlık ve davranış notlarını görecek.', edit: 'Veliye giden günlük raporları yazabilecek.' } },
  { id: 'parents', label: 'Veliler', hint: 'Veli iletişim ve acil durum bilgileri', levels: ['none', 'view', 'edit'],
    risk: { view: 'Tüm velilerin iletişim bilgilerini görecek.', edit: 'Tüm veli kayıtlarını değiştirebilecek ve silebilecek.' } },
  { id: 'payments', label: 'Ödeme Takibi', hint: 'Aidatlar ve gecikmeler', levels: ['none', 'view', 'edit'],
    risk: { view: 'Ailelerin ödeme ve borç bilgilerini görecek.', edit: 'Ödemeleri değiştirebilecek ve silebilecek.' } },
  { id: 'announcements', label: 'Duyurular', hint: 'Yayındaki duyurular', levels: ['none', 'view', 'edit'],
    risk: { edit: 'Kurum adına duyuru yayınlayabilecek.' } },
  { id: 'foodMenus', label: 'Yemek Menüsü', hint: 'Haftalık menü ve alerjenler', levels: ['none', 'view', 'edit'],
    risk: { edit: 'Yemek menüsünü değiştirebilecek.' } },
  { id: 'cleaning', label: 'Temizlik Takibi', hint: 'Tüm alanlar ve onaylar. Görevli, kendi alanını bu yetki olmadan da görür.', levels: ['none', 'view', 'edit'],
    risk: { edit: 'Temizlik alanlarını ve görevlilerini değiştirebilecek.' } },
  { id: 'staff', label: 'Personel', hint: 'Çalışan bilgileri, izin ve performans', levels: ['none', 'view', 'edit'],
    risk: { view: 'Çalışanların telefon, izin ve performans bilgilerini görecek.', edit: 'Personel kayıtlarını ve izinleri değiştirebilecek.' } },
  { id: 'settings', label: 'Kurum Ayarları', hint: 'Kurum adı ve sınıf listesi', levels: ['none', 'edit'],
    risk: { edit: 'Kurum adını ve sınıfları değiştirebilecek.' } }
];
const labelOf = (id) => MODULES.find((m) => m.id === id).label;
export const CLEANER_JOB = 'Temizlik Personeli';
/** Sınıfa göre süzülen bölümler */
const PER_CLASS = ['students', 'allergies', 'attendance', 'dailyReports'];

const EVERYTHING = {
  students: 'edit', allergies: 'view', attendance: 'edit', dailyReports: 'edit', parents: 'edit',
  payments: 'edit', announcements: 'edit', foodMenus: 'edit', cleaning: 'view', staff: 'edit', settings: 'edit'
};
const TEACHING = { students: 'view', allergies: 'view', attendance: 'edit', dailyReports: 'edit', announcements: 'view', foodMenus: 'view' };
const BASIC = { announcements: 'view' };

/** Göreve göre otomatik yetkiler. must: kapatılırsa kişi işini yapamaz. */
export const JOBS = {
  'Müdür': { role: 'manager', allClasses: true, perms: EVERYTHING, must: ['students'] },
  'Müdür Yardımcısı': { allClasses: true, perms: { ...EVERYTHING, payments: 'none', staff: 'view', settings: 'none' }, must: ['students'] },
  'Baş Öğretmen': { allClasses: true, perms: { ...TEACHING, announcements: 'edit', cleaning: 'view' }, must: ['attendance', 'dailyReports', 'allergies'] },
  'Zümre Öğretmeni': { perms: TEACHING, must: ['attendance', 'dailyReports', 'allergies'] },
  'Öğretmen': { perms: TEACHING, must: ['attendance', 'dailyReports', 'allergies'] },
  'Yardımcı Öğretmen': { perms: { ...TEACHING, dailyReports: 'view' }, must: ['attendance', 'allergies'] },
  'Muhasebe': { allClasses: true, perms: { students: 'view', parents: 'view', payments: 'edit', announcements: 'view' }, must: ['payments'] },
  'Aşçı': { allClasses: true, perms: { allergies: 'view', foodMenus: 'edit', announcements: 'view' }, must: ['foodMenus', 'allergies'] },
  'Temizlik Personeli': { perms: BASIC, must: [] },
  'Güvenlik': { perms: BASIC, must: [] },
  'Şoför': { perms: BASIC, must: [] },
  'Diğer': { perms: BASIC, must: [] }
};
export const JOB_NAMES = Object.keys(JOBS);

/**
 * Yetki devri: kurucu bir kişiye bazı görevlerin yetkilerini ayarlama hakkı verebilir.
 * Üye kaydında manages: { görev: { allClasses, perms } } durur; değer, o görev için verilebilecek üst sınırdır
 * (görevin otomatik yetkileri). Üstünü yalnızca kurucu verir. Müdürlük devredilemez.
 */
export const DELEGABLE_JOBS = JOB_NAMES.filter((job) => JOBS[job].role !== 'manager');
export const LEADERS = ['Müdür', 'Müdür Yardımcısı', 'Baş Öğretmen', 'Zümre Öğretmeni'];

const complete = (perms) => Object.fromEntries(MODULES.map(({ id }) => [id, perms[id] || 'none']));
export const jobRole = (job) => JOBS[job]?.role || 'teacher';
export const jobAccess = (job) => ({ allClasses: !!JOBS[job]?.allClasses, perms: complete(JOBS[job]?.perms || {}) });

export const delegation = (jobs) => Object.fromEntries(jobs.map((job) => [job, jobAccess(job)]));
export const managedJobs = (member) => (member?.role === 'owner' ? JOB_NAMES : DELEGABLE_JOBS.filter((job) => member?.manages?.[job]));

/** manager, target kişisinin yetkisini değiştirebilir mi? (firestore.rules ile aynı) */
export const canManage = (manager, target) => {
  if (!manager || !target || target.role === 'owner') return false;
  if (manager.role === 'owner') return true;
  return target.role === 'teacher' && !managedJobs(target).length && managedJobs(manager).includes(target.job);
};

/** Devredilen kişinin bir bölümde verebileceği düzeyler. limit yoksa (kurucu) hepsi. */
export const grantable = (limit, module, level, current = 'none') =>
  !limit || level === current || atLeast(limit.perms[module], level);
/** Görevin otomatik yetkileri, üst sınırı aşmadan */
export const limitedAccess = (job, limit) => {
  const base = jobAccess(job);
  if (!limit) return base;
  return {
    allClasses: base.allClasses && !!limit.allClasses,
    perms: Object.fromEntries(Object.entries(base.perms).map(([id, level]) => [id, atLeast(limit.perms[id], level) ? level : limit.perms[id] || 'none']))
  };
};

// Yetkileri henüz onaylanmamış eski üyeler
const LEGACY = { manager: EVERYTHING, teacher: TEACHING };

/** Üyenin geçerli yetkileri */
export const memberAccess = (member) => {
  if (!member) return { allClasses: false, perms: complete({}) };
  if (member.role === 'owner') return { allClasses: true, perms: { ...EVERYTHING, cleaning: 'edit', team: 'edit', guardians: 'edit', subscription: 'edit' } };
  return {
    allClasses: member.role === 'manager' || !!member.allClasses,
    perms: complete(member.perms || LEGACY[member.role] || {})
  };
};
export const allows = (access, module, min = 'view') => atLeast(access.perms[module], min);

// [bölüm, bu düzeyde, şunu gerektirir, en az]
const NEEDS = [
  ['attendance', 'view', 'students', 'view'],
  ['dailyReports', 'view', 'students', 'view'],
  ['parents', 'view', 'students', 'view'],
  ['payments', 'edit', 'students', 'view'],
  ['students', 'edit', 'parents', 'edit']
];
const BELOW = { view: 'none', edit: 'view' };

/** Bir bölümü değiştirir, ona bağlı bölümleri tutarlı hale getirir. */
export const setLevel = (perms, module, level) => {
  const next = { ...perms, [module]: level };
  const raising = atLeast(level, perms[module] || 'none');
  for (let changed = true; changed;) {
    changed = false;
    for (const [from, min, to, need] of NEEDS) {
      if (atLeast(next[from], min) && !atLeast(next[to], need)) {
        if (raising) next[to] = need; else next[from] = BELOW[min];
        changed = true;
      }
    }
  }
  const notes = MODULES
    .filter(({ id }) => id !== module && next[id] !== (perms[id] || 'none'))
    .map(({ id }) => `“${labelOf(id)}” da “${LEVELS[next[id]]}” yapıldı, çünkü “${labelOf(module)}” ile birlikte çalışıyor.`);
  return { perms: next, notes };
};

/**
 * Kurucunun seçimini göreve göre denetler.
 * errors: kaydetmeyi engeller. warnings: okuyup onaylaması gerekir.
 */
export const checkAccess = ({ job, allClasses, classes, perms, manages = {} }) => {
  if (!JOBS[job]) return { errors: ['Görev seçin.'], warnings: [] };
  const expected = jobAccess(job);
  const errors = [];
  const warnings = [];

  const classBased = PER_CLASS.filter((id) => atLeast(perms[id], 'view'));
  if (!allClasses && !classes.length && classBased.length) {
    errors.push(`Sınıf seçilmedi. ${classBased.map(labelOf).join(', ')} için en az bir sınıf seçin veya bu bölümleri kapatın.`);
  }
  if (allClasses && !expected.allClasses && classBased.length) {
    warnings.push(`Tüm sınıflardaki çocukların bilgilerine ulaşacak. ${job} için genellikle yalnızca kendi sınıfı seçilir.`);
  }
  for (const { id, label, risk } of MODULES) {
    const level = perms[id] || 'none';
    if (RANK[level] > RANK[expected.perms[id]] && risk[level]) {
      warnings.push(`${label}: ${risk[level]} ${job} için genellikle ${expected.perms[id] === 'none' ? 'kapalıdır' : 'yalnızca görüntüleme açıktır'}.`);
    } else if (JOBS[job].must.includes(id) && RANK[level] < RANK[expected.perms[id]]) {
      warnings.push(`${label}: ${level === 'none' ? 'kapalı' : 'yalnızca görüntüleme'}. ${job} bu yetki olmadan işini tam yapamayabilir.`);
    }
  }
  const delegated = Object.keys(manages);
  if (delegated.length && !LEADERS.includes(job)) warnings.push(`${job} başkalarının yetkisini ayarlayabilecek. Bu genellikle müdür, baş öğretmen veya zümre öğretmenine verilir.`);
  if (delegated.includes(CLEANER_JOB) && !atLeast(perms.cleaning, 'edit')) warnings.push('Temizlik personelini yönetecek ama temizlik alanlarını atayamayacak. “Temizlik Takibi” için “Değiştirir” seçin.');
  if (MODULES.every(({ id }) => !atLeast(perms[id], 'view'))) warnings.push('Hiçbir bölüm açık değil. Kişi giriş yapabilir ama boş bir ekran görür.');
  return { errors, warnings };
};

/** Okunur özet: { view: [...], edit: [...], none: [...] } */
export const summarize = (perms) => Object.fromEntries(Object.keys(LEVELS).map((level) => [
  level, MODULES.filter(({ id }) => (perms[id] || 'none') === level).map(({ label }) => label)
]));

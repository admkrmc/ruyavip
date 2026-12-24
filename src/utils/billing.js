/** Türkiye fiyatı ve öğrenci hakkı hesapları. Sınırları firestore.rules uygular. */
export const YEARLY_PRICE = 390; // öğrenci başı, KDV dahil, 12 ay
export const MIN_SEATS = 20;
export const PACK_SIZE = 10; // satış 10'arlı pakettir; firestore.rules ile aynı olmalı
export const TRIAL_DAYS = 14;
export const TRIAL_SEATS = 50; // firestore.rules ile aynı olmalı
export const GRACE_DAYS = 15; // firestore.rules ile aynı olmalı

const DAY = 86400000;

/** Öğrenci sayısını tam pakete yuvarlar */
export const packedSeats = (students) => Math.max(MIN_SEATS, Math.ceil((Math.floor(students) || 0) / PACK_SIZE) * PACK_SIZE);
export const purchaseTotal = (students) => packedSeats(students) * YEARLY_PRICE;

/** Bir yıl sonrası; 29 Şubat 28 Şubat olur */
export const extendYear = (date) => {
  const next = new Date(date);
  next.setFullYear(next.getFullYear() + 1);
  if (next.getMonth() !== date.getMonth()) next.setDate(0);
  return next;
};

/** Dönem sonuna kalan ay; başlanan ay tam sayılır (en az 1, en çok 12). */
export const monthsLeft = (validUntil, now = new Date()) => {
  let months = (validUntil.getFullYear() - now.getFullYear()) * 12 + validUntil.getMonth() - now.getMonth();
  const end = new Date(now);
  end.setDate(1);
  end.setMonth(now.getMonth() + months);
  end.setDate(Math.min(now.getDate(), new Date(end.getFullYear(), end.getMonth() + 1, 0).getDate()));
  if (validUntil > end) months += 1;
  return Math.min(12, Math.max(1, months));
};

/** Dönem ortasında eklenen öğrencinin ücreti */
export const extraSeatPrice = (validUntil, now) => (YEARLY_PRICE * monthsLeft(validUntil, now)) / 12;

export const billingStatus = (billing, now = new Date()) => {
  const trial = billing.plan === 'trial';
  const closesAt = new Date(billing.validUntil.getTime() + (trial ? 0 : GRACE_DAYS * DAY));
  return {
    trial,
    used: billing.activeIds.length,
    left: Math.max(0, billing.seats - billing.activeIds.length),
    daysLeft: Math.max(0, Math.ceil((billing.validUntil - now) / DAY)),
    inGrace: now >= billing.validUntil && now < closesAt,
    closed: now >= closesAt,
    closesAt
  };
};

/** Günlük raporun hem personel hem veli ekranında kullanılan gösterimi */
export const MOODS = {
  happy: ['😊', 'Mutlu'], energetic: ['😄', 'Enerjik'], calm: ['😌', 'Sakin'],
  tired: ['😴', 'Yorgun'], sad: ['😢', 'Üzgün'], cranky: ['😠', 'Huysuz']
};
export const MEALS = { breakfast: 'Kahvaltı', lunch: 'Öğle yemeği', snack: 'Ara öğün' };

const note = (text) => (text ? ` (${text})` : '');
export const reportSummary = (r) => [
  ...Object.entries(MEALS).filter(([key]) => r[key]).map(([key, label]) => `${label}: ${r[key]}${note(r[`${key}Note`])}`),
  r.slept
    ? `Uyku: ${[r.sleepStart, r.sleepEnd].filter(Boolean).join('–') || 'Uyudu'}${note(r.sleepQuality)}`
    : 'Uyku: Uyumadı',
  ...(r.bathroomCount !== '' ? [`Tuvalet: ${r.bathroomCount} kez${note(r.bathroomNote)}`] : []),
  `Sağlık: ${r.health}${note(r.healthNote)}`
];

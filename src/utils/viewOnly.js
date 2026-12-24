/** Destek görünümünde firma yalnızca bakar: yazma, dosya indirme ve WhatsApp kapalıdır. Yazmayı kurallar da reddeder. */
let active = false;
export const setViewOnly = (value) => { active = value; };
export const isViewOnly = () => active;
export const VIEW_ONLY_TEXT = 'Destek görünümündesiniz: yalnızca bakabilirsiniz, değişiklik yapılamaz.';
export const assertWritable = () => {
  if (active) throw Object.assign(new Error('view-only'), { userMessage: VIEW_ONLY_TEXT });
};

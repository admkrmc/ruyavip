/**
 * Ürünü satan firmanın yönetici hesapları (Firebase kullanıcı kimlikleri).
 * Asıl denetim firestore.rules isFirm() içindedir; iki liste aynı olmalıdır.
 */
export const FIRM_ADMINS = ['firma-yonetici'];
export const isFirmAdmin = (user) => !!user && FIRM_ADMINS.includes(user.uid);

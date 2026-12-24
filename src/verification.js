/**
 * Telefona gelen 6 haneli kodla onay. Gerçek yayına geçene kadar beklemede (kapalı).
 * Kapalıyken: davetli kişi şifresini kod olmadan oluşturur, sıfırlama e-postadaki bağlantıyla yapılır.
 * Açmak için burayı ve firestore.rules phoneCodeOn() değerini birlikte true yapın;
 * önce Firebase'de SMS ayarları tamamlanmalıdır (CLAUDE.md).
 */
export const PHONE_CODE = false;

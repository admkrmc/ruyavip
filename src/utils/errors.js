const messages = {
  'permission-denied': 'Bu işlem yapılamadı. Yetkiniz olmayabilir veya kullanım süreniz dolmuş olabilir.',
  unavailable: 'Sunucuya ulaşılamıyor. İnternet bağlantınızı kontrol edin.',
  'resource-exhausted': 'Günlük kullanım sınırına ulaşıldı. Lütfen daha sonra tekrar deneyin.',
  'auth/invalid-credential': 'E-posta veya şifre yanlış.',
  'auth/wrong-password': 'E-posta veya şifre yanlış.',
  'auth/user-not-found': 'E-posta veya şifre yanlış.',
  'auth/invalid-email': 'Geçerli bir e-posta adresi girin.',
  'auth/email-already-in-use': 'Bu e-posta ile zaten bir hesap var. “Hesabım var, giriş yapayım” ile girin.',
  'auth/credential-already-in-use': 'Bu telefon başka bir hesaba bağlı. Her kişi kendi telefonunu kullanmalıdır.',
  'auth/invalid-verification-code': 'Kod yanlış. Telefonunuza gelen 6 haneli kodu yazın.',
  'auth/code-expired': 'Kodun süresi doldu. Yeni kod isteyin.',
  'auth/session-expired': 'Kodun süresi doldu. Yeni kod isteyin.',
  'auth/invalid-phone-number': 'Telefon numarası geçerli değil.',
  'auth/quota-exceeded': 'Şu anda SMS gönderilemiyor. Lütfen daha sonra deneyin.',
  'auth/billing-not-enabled': 'SMS gönderimi henüz açılmadı.',
  'auth/captcha-check-failed': 'Güvenlik denetimi geçilemedi. Sayfayı yenileyip tekrar deneyin.',
  'auth/requires-recent-login': 'Güvenlik için çıkış yapıp yeniden girin.',
  'auth/weak-password': 'Şifre en az 6 karakter olmalı.',
  'auth/operation-not-allowed': 'Yeni hesap oluşturma şu anda kapalı.',
  'auth/admin-restricted-operation': 'Yeni hesap oluşturma şu anda kapalı.',
  'auth/user-disabled': 'Bu hesap devre dışı bırakılmış.',
  'auth/too-many-requests': 'Çok fazla deneme yapıldı. Biraz bekleyip tekrar deneyin.',
  'auth/network-request-failed': 'İnternet bağlantınızı kontrol edin.'
};

export const errorMessage = (err) =>
  err?.userMessage || messages[err?.code] || 'Beklenmeyen bir hata oluştu. Lütfen tekrar deneyin.';

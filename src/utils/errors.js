const messages = {
  'permission-denied': 'Bu işlem için yetkiniz yok.',
  unavailable: 'Sunucuya ulaşılamıyor. İnternet bağlantınızı kontrol edin.',
  'resource-exhausted': 'Günlük kullanım sınırına ulaşıldı. Lütfen daha sonra tekrar deneyin.',
  'auth/invalid-credential': 'E-posta veya şifre yanlış.',
  'auth/wrong-password': 'E-posta veya şifre yanlış.',
  'auth/user-not-found': 'E-posta veya şifre yanlış.',
  'auth/invalid-email': 'Geçerli bir e-posta adresi girin.',
  'auth/user-disabled': 'Bu hesap devre dışı bırakılmış.',
  'auth/too-many-requests': 'Çok fazla deneme yapıldı. Biraz bekleyip tekrar deneyin.',
  'auth/network-request-failed': 'İnternet bağlantınızı kontrol edin.'
};

export const errorMessage = (err) =>
  messages[err?.code] || 'Beklenmeyen bir hata oluştu. Lütfen tekrar deneyin.';

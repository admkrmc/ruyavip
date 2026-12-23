/**
 * Mesaj akışı. Asıl denetim firestore.rules /messages içindedir.
 * Her mesaj bir üst yetkiliye gider, onaylandıkça kurucuya kadar çıkar; son kişi ilgilisine gönderir.
 * Kurucu bir kişiye messaging.direct verirse o kişi onaysız gönderir.
 */
export const OWNER = 'owner'; // holder değeri: kurucuda bekliyor
export const BODY_LIMIT = 2000;

/** Velinin hazır bildirimleri: onay beklemez, kurucu + müdür + sınıf öğretmenine aynı anda gider. */
export const URGENT = {
  absent: { label: 'Gelmeyecek', ask: 'Nedeni (isteğe bağlı)' },
  late: { label: 'Geç gelecek', ask: 'Tahmini saat (isteğe bağlı)' },
  early: { label: 'Erken alınacak', ask: 'Saat kaçta?', required: true },
  pickup: { label: 'Başkası teslim alacak', ask: 'Kim alacak? Ad soyad ve yakınlığı', required: true, caution: 'Teslim etmeden önce veliyi arayıp doğrulayın, kimlik kontrol edin.' },
  medicine: { label: 'İlacı var', ask: 'İlacın adı, saati ve miktarı', required: true, caution: 'İlaç vermeden önce veliyle doğrulayın.' },
  sick: { label: 'Rahatsız', ask: 'Belirtiler, dikkat edilecekler', required: true }
};

/** Mesajı yazanın seçtiği tür. Velinin şikayeti her zaman doğrudan kurucuya gider. */
export const TOPICS = { complaint: 'Şikayet', request: 'Talep', info: 'Bildirim', thanks: 'Teşekkür', other: 'Diğer' };

/** Kişinin görevinin bağlı olduğu kişi; yoksa kurucu. handled: mesajı zaten görenler (döngü olmasın). */
export const superiorOf = (members, uid, handled = []) => {
  const job = members[uid]?.job;
  const found = Object.entries(members)
    .filter(([id, m]) => id !== uid && !handled.includes(id) && m.role !== 'owner' && job && m.manages?.[job])
    .sort(([, a], [, b]) => a.name.localeCompare(b.name, 'tr'));
  return found[0]?.[0] || OWNER;
};

/** İlgilisine doğrudan gönderebilir mi? side: mesajı yazan taraf ('staff' | 'parent') */
export const canDeliver = (member, uid, side, inbox) =>
  member?.role === 'owner' || !!member?.messaging?.direct || (side === 'parent' && !!inbox && inbox === uid);

/** Mesaj bu kişinin işlemini mi bekliyor? Bekleyen kişi ekipten ayrıldıysa mesaj kurucuya düşer. */
export const awaits = (message, uid, members) => message.status === 'pending' && (
  message.holder === uid || (members[uid]?.role === 'owner' && (message.holder === OWNER || !members[message.holder]))
);

export const isReceived = (message, uid) => message.status === 'delivered' && message.targetUid === uid;
export const kindOf = (side, target) => (side === 'parent' || ['guardian', 'student'].includes(target) ? 'parent' : 'staff');

export const trailOf = (message) => Object.keys(message.trail).sort((a, b) => a - b).map((key) => message.trail[key]);
export const entryTime = (entry) => entry?.at?.toDate?.() ?? null;
export const lastTime = (message) => entryTime(trailOf(message).at(-1));

const entry = (me, action, now, extra) => ({ uid: me.uid, name: me.name, action, at: now, ...extra });
const next = (message, value) => ({ [`trail.${Object.keys(message.trail).length}`]: value });

/**
 * Yeni mesaj kaydı. me: { uid, name, label }, to: { target, targetUid, targetName, studentId, studentName, className }
 * holder verilirse onaya gider; verilmezse doğrudan iletilir.
 */
export const compose = ({ side, me, to, body, quote = '', holder = '', urgent = '', forDay = '', confidential = false, type = '', day, now }) => {
  const pending = !!holder;
  const reader = pending ? (holder === OWNER ? '' : holder) : to.targetUid;
  return {
    side, kind: kindOf(side, to.target), urgent: !!urgent, type: urgent || type, forDay, confidential,
    fromUid: me.uid, fromName: me.name, fromLabel: me.label || '',
    target: to.target, targetUid: to.targetUid || '', targetName: to.targetName || '',
    studentId: to.studentId || '', studentName: to.studentName || '', className: to.className || '',
    body: body.trim(), quote: quote.slice(0, 200),
    status: pending ? 'pending' : 'delivered', holder,
    viewers: [...new Set([me.uid, reader].filter(Boolean))],
    trail: { 0: entry(me, 'write', now) }, day, month: day.slice(0, 7)
  };
};

/** Onayla ve bir üste gönder */
export const forwardPatch = (message, me, holder, now) => ({
  holder, viewers: holder === OWNER ? message.viewers : [...new Set([...message.viewers, holder])],
  ...next(message, entry(me, 'forward', now))
});

/** İlgilisine gönder. target 'office' ise mesaj kimseye iletilmeden kapanır. */
export const deliverPatch = (message, me, to, now) => ({
  status: 'delivered', holder: '', kind: kindOf(message.side, to.target),
  target: to.target, targetUid: to.targetUid || '', targetName: to.targetName || '',
  // Veliden gelen mesajın hangi çocuğa ait olduğu değişmez
  ...(message.side === 'staff' && { studentId: to.studentId || '', studentName: to.studentName || '', className: to.className || '' }),
  viewers: [...new Set([...message.viewers, to.targetUid].filter(Boolean))],
  ...next(message, entry(me, 'deliver', now))
});

/**
 * İsmi gizleyerek ilet: alıcıya göndereni, çocuğu ve sınıfı içermeyen AYRI bir kayıt gider.
 * Asıl kayıt yönetimde kalır; alıcı onu okuyamaz. İkisi aynı toplu işlemde yazılmalıdır.
 */
export const HIDDEN = 'hidden';
export const hiddenDelivery = (message, me, to, body, copyId, day, now) => ({
  copy: compose({ side: 'staff', type: HIDDEN, me, to: { target: 'staff', targetUid: to.targetUid, targetName: to.targetName }, body, day, now }),
  patch: { ...deliverPatch(message, me, { target: 'office', targetName: to.targetName }, now), copyId }
});

/** İsim gizliyken seçilebilecek kişiler: asıl mesajı zaten görebilenler olamaz */
export const canReceiveHidden = (message, uid, member) => member.role !== 'owner' && !message.viewers.includes(uid)
  && !(member.role === 'manager' && (member.messaging?.sees || []).includes(message.kind));

export const returnPatch = (message, me, note, now) => ({ status: 'returned', holder: '', ...next(message, entry(me, 'return', now, { note: note.trim() })) });
export const seenPatch = (message, me, now) => next(message, entry(me, 'seen', now));

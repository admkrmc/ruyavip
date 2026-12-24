import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, updateProfile, signOut, onAuthStateChanged, updatePassword, deleteUser,
  EmailAuthProvider, linkWithCredential, RecaptchaVerifier, signInWithPhoneNumber, linkWithPhoneNumber
} from 'firebase/auth';
import { auth } from '../firebase/config';
import * as service from '../services/firestore';
import { byName, contactKey } from '../utils/helpers';
import { allows, canManage, managedJobs, memberAccess } from '../utils/permissions';
import { isFirmAdmin } from '../firm';
import { PHONE_CODE } from '../verification';
import { errorMessage } from '../utils/errors';
import { assertWritable } from '../utils/viewOnly';
import { billingStatus } from '../utils/billing';

const AuthContext = createContext();
const SELECTED_KEY = 'selectedInstitution';

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};

/** Kişinin kurumdaki görevine göre görebildikleri */
const memberValue = (currentInstitution, uid) => {
  const me = currentInstitution?.members[uid];
  const access = memberAccess(me);
  return {
    role: me?.role,
    isOwner: me?.role === 'owner',
    /** Yetkisini ayarlayabildiği görevler: kurucuda hepsi, devredilen kişide seçilenler */
    managedJobs: managedJobs(me),
    /** Devredilen kişinin o görev için üst sınırı; kurucuda sınır yoktur */
    grantLimit: (job) => (me?.role === 'owner' ? null : me?.manages?.[job]),
    canManageMember: (target) => target !== uid && canManage(me, currentInstitution?.members[target]),
    allClasses: access.allClasses,
    /** Kişinin çalışabildiği sınıflar */
    myClasses: access.allClasses ? currentInstitution?.classes || [] : me?.classes || [],
    canView: (module) => allows(access, module),
    canEdit: (module) => allows(access, module, 'edit')
  };
};

export const AuthProvider = ({ children }) => {
  const [currentUser, setCurrentUser] = useState(null);
  const [, setAccountVersion] = useState(0); // hesaba e-posta/telefon bağlanınca Firebase olay göndermez
  const [userProfile, setUserProfile] = useState(null);
  const [institutions, setInstitutions] = useState([]);
  const [selectedId, setSelectedId] = useState(() => localStorage.getItem(SELECTED_KEY));
  const [billing, setBilling] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let stopInstitutions = () => {};
    let stopProfile = () => {};

    const stopAuth = onAuthStateChanged(auth, (user) => {
      stopInstitutions();
      stopProfile();
      stopInstitutions = () => {};
      stopProfile = () => {};
      setCurrentUser(user);
      setUserProfile(null);
      setInstitutions([]);
      setError(null);

      if (!user) {
        setLoading(false);
        return;
      }

      setLoading(true);
      // Profil: gösterilecek isim ve veli olduğu okullar (guardianOf). null: henüz yüklenmedi.
      stopProfile = service.subscribeDoc('users', user.uid, (data) => setUserProfile(data || {}), () => setUserProfile({}));
      stopInstitutions = service.subscribeWithPending(
        'institutions',
        (list, pending) => {
          // Yeni kurum sunucuya yazılmadan açılmaz: alt kayıtların okunması reddedilir ve Firestore dinleyicileri çöker.
          setInstitutions((prev) => list.filter((i) => !pending.includes(i.id) || prev.some((p) => p.id === i.id)).sort(byName));
          setError(null);
          setLoading(false);
        },
        (err) => { setError(errorMessage(err)); setLoading(false); },
        { where: [['memberIds', 'array-contains', user.uid]] }
      );
    });

    return () => { stopInstitutions(); stopProfile(); stopAuth(); };
  }, []);

  const currentInstitution = institutions.find((i) => i.id === selectedId) || institutions[0] || null;
  const institutionId = currentInstitution?.id;

  // Öğrenci hakkı ve süre. Yeni kurum sunucuya yazılırken ilk okuma reddedilebilir, bu yüzden birkaç kez denenir.
  useEffect(() => {
    if (!institutionId) return undefined;
    let stop = () => {};
    let timer;
    let tries = 0;
    const listen = () => {
      stop = service.subscribeDoc('billing', institutionId,
        (data) => { if (data) setBilling({ ...data, validUntil: data.validUntil.toDate() }); },
        (err) => {
          tries += 1;
          if (tries < 6) timer = setTimeout(listen, 500 * tries);
          else setError(errorMessage(err));
        });
    };
    listen();
    return () => { clearTimeout(timer); stop(); };
  }, [institutionId]);

  const switchInstitution = (id) => {
    localStorage.setItem(SELECTED_KEY, id);
    setSelectedId(id);
  };

  // --- Hesap: şifre ancak telefona gelen kodla oluşturulur veya sıfırlanır ---
  const refreshAccount = async () => {
    await auth.currentUser.getIdToken(true); // kurallar e-postayı ve telefonu jetondan okur
    setAccountVersion((v) => v + 1);
  };
  /** Girişli hesaba telefon bağlar; girişsizse telefonun hesabına sokar. Sonuç: { confirm(kod) } */
  const sendCode = async (phone, container) => {
    const spot = container.appendChild(document.createElement('div')); // her gönderimde yeni denetim kutusu gerekir
    const verifier = new RecaptchaVerifier(auth, spot, { size: 'invisible' });
    try {
      return await (auth.currentUser ? linkWithPhoneNumber(auth.currentUser, phone, verifier) : signInWithPhoneNumber(auth, phone, verifier));
    } finally {
      verifier.clear();
    }
  };
  const isRegistered = async (email, phone) => !!(await service.getById('registered', await contactKey(email, phone)));
  /** Doğrulanmış e-posta + telefon çiftini kaydeder; şifre sıfırlama buna bakar. */
  const savePhone = async () => {
    await refreshAccount();
    const { email, phoneNumber } = auth.currentUser;
    await service.set('registered', await contactKey(email, phoneNumber), {});
  };
  /** Davetli kişinin e-posta ve şifresini oluşturur; telefon onayı açıksa telefonu önceden doğrulanmıştır. */
  const finishAccount = async ({ name, email, password }) => {
    if (!PHONE_CODE) {
      const { user: created } = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(created, { displayName: name.trim() });
      return;
    }
    const user = auth.currentUser;
    try {
      await linkWithCredential(user, EmailAuthProvider.credential(email, password));
    } catch (err) {
      // E-postanın eski hesabı var: telefon boşta kalsın ki o hesaba bağlanabilsin
      if (err.code === 'auth/email-already-in-use') await deleteUser(user);
      throw err;
    }
    await updateProfile(user, { displayName: name.trim() });
    await savePhone();
  };
  /** Sıfırlamada koddan sonra: telefon gerçekten bu e-postanın hesabına mı ait? */
  const confirmOwner = async (email) => {
    const user = auth.currentUser;
    if (user.email?.toLowerCase() === email.trim().toLowerCase()) return;
    if (user.email) await signOut(auth); else await deleteUser(user);
    throw Object.assign(new Error('not-registered'), { userMessage: 'Kayıtlı kullanıcı değil.' });
  };

  /** Firmanın açtığı okulu kurucu teslim alır. Paketi (billing) firma önceden yazmıştır. */
  const openPurchased = async (code, invite, classes) => {
    const id = invite.institutionId;
    const { uid, displayName } = auth.currentUser;
    await service.commitBatch([
      {
        type: 'set', path: 'institutions', id,
        data: { name: invite.institutionName, classes, memberIds: [uid], members: { [uid]: { role: 'owner', classes: [], name: displayName || invite.name, email: invite.email, invite: code } } }
      },
      { type: 'delete', path: 'ownerInvites', id: code }
    ]);
    switchInstitution(id);
  };

  /** Daveti kabul eder: kişi kuruma eklenir, davet silinir. */
  const joinInstitution = async (id, code, invite) => {
    const { uid, displayName } = auth.currentUser;
    const member = { role: invite.role, classes: invite.classes, name: displayName || invite.name, email: invite.email, invite: code };
    // Yetki alanları davettekiyle birebir aynı olmalı (kurallar denetler)
    for (const key of ['job', 'allClasses', 'perms', 'manages']) if (key in invite) member[key] = invite[key];
    await service.commitBatch([
      { type: 'update', path: 'institutions', id, data: { [`members.${uid}`]: member, memberIds: service.listAdd(uid), lastChange: uid } },
      { type: 'delete', path: `institutions/${id}/invites`, id: code }
    ]);
    switchInstitution(id);
  };

  /** Veli davetini kabul eder. Veli kurum üyesi olmaz; ayrı guardians kaydı oluşur. */
  const joinAsParent = async (id, code, { name, email, relation, children: kids, canMessage }) => {
    const { uid } = auth.currentUser;
    await service.commitBatch([
      { type: 'set', path: `institutions/${id}/guardians`, id: uid, data: { name, email, relation, children: kids, canMessage, invite: code } },
      { type: 'set', path: 'users', id: uid, data: { guardianOf: service.listAdd(id) } },
      { type: 'delete', path: `institutions/${id}/guardianInvites`, id: code }
    ]);
  };

  /** changes null ise kişi kurumdan çıkarılır. */
  const changeMember = (uid, changes) => service.update('institutions', institutionId, changes
    ? { [`members.${uid}`]: { ...currentInstitution.members[uid], ...changes }, lastChange: uid }
    : { [`members.${uid}`]: service.removeField(), memberIds: service.listRemove(uid), lastChange: uid });

  const billingReady = billing?.id === institutionId;

  const value = {
    ...memberValue(currentInstitution, currentUser?.uid),
    // Başka kurumun verisi geçiş anında görünmesin
    billing: billing && billingReady ? { ...billing, ...billingStatus(billing) } : null,
    /** Ürünü satan firmanın yöneticisi */
    isFirm: isFirmAdmin(currentUser),
    openPurchased,
    joinInstitution,
    joinAsParent,
    changeMember,
    currentUser,
    userProfile,
    institutions,
    currentInstitution,
    loading,
    error,
    sendCode,
    isRegistered,
    savePhone,
    finishAccount,
    confirmOwner,
    changePassword: (password) => updatePassword(auth.currentUser, password),
    signIn: (email, password) => signInWithEmailAndPassword(auth, email.trim(), password),
    sendResetEmail: (email) => sendPasswordResetEmail(auth, email.trim()),
    signOut: () => signOut(auth),
    switchInstitution,
    updateInstitution: (id, data) => service.update('institutions', id, data)
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

/** Firmanın destek görünümü: ekranlar uid kişisinin gördüğü gibi çizilir. Yazma kapalıdır (utils/viewOnly ve firestore.rules). */
export const SupportProvider = ({ institution, billing, uid, children }) => {
  const parent = useAuth();
  const member = institution.members[uid];
  const plan = { ...billing, validUntil: billing.validUntil.toDate() };
  const value = {
    ...parent,
    ...memberValue(institution, uid),
    support: true,
    isFirm: false,
    currentUser: { uid, email: member.email, displayName: member.name },
    userProfile: {},
    institutions: [institution],
    currentInstitution: institution,
    billing: { ...plan, ...billingStatus(plan) },
    switchInstitution: () => {},
    // Kişinin ekranındaki düğmeler görünür ama çalışmaz
    changeMember: async () => assertWritable(),
    signOut: () => window.location.assign('/dashboard')
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

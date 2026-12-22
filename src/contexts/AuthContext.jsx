import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  signInWithEmailAndPassword, createUserWithEmailAndPassword, updateProfile, signOut, onAuthStateChanged, sendPasswordResetEmail
} from 'firebase/auth';
import { auth } from '../firebase/config';
import * as service from '../services/firestore';
import { byName } from '../utils/helpers';
import { errorMessage } from '../utils/errors';
import { billingStatus, TRIAL_DAYS, TRIAL_SEATS } from '../utils/billing';

const AuthContext = createContext();
const SELECTED_KEY = 'selectedInstitution';

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};

export const AuthProvider = ({ children }) => {
  const [currentUser, setCurrentUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [institutions, setInstitutions] = useState([]);
  const [selectedId, setSelectedId] = useState(() => localStorage.getItem(SELECTED_KEY));
  const [billing, setBilling] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let stopInstitutions = () => {};

    const stopAuth = onAuthStateChanged(auth, (user) => {
      stopInstitutions();
      stopInstitutions = () => {};
      setCurrentUser(user);
      setUserProfile(null);
      setInstitutions([]);
      setError(null);

      if (!user) {
        setLoading(false);
        return;
      }

      setLoading(true);
      // Profil yalnızca isim göstermek için; yoksa e-posta kullanılır.
      service.getById('users', user.uid).then(setUserProfile).catch(() => {});
      stopInstitutions = service.subscribe(
        'institutions',
        (list) => { setInstitutions(list.sort(byName)); setError(null); setLoading(false); },
        (err) => { setError(errorMessage(err)); setLoading(false); },
        { where: [['memberIds', 'array-contains', user.uid]] }
      );
    });

    return () => { stopInstitutions(); stopAuth(); };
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

  const createInstitution = async ({ name, classes }) => {
    const id = service.newId('institutions');
    const { uid, email, displayName } = auth.currentUser;
    await service.commitBatch([
      {
        type: 'set', path: 'institutions', id,
        data: { name: name.trim(), classes, memberIds: [uid], members: { [uid]: { role: 'owner', classes: [], name: displayName || email, email } } }
      },
      {
        type: 'set', path: 'billing', id,
        data: { plan: 'trial', seats: TRIAL_SEATS, activeIds: [], validUntil: new Date(Date.now() + TRIAL_DAYS * 86400000) }
      }
    ]);
    switchInstitution(id);
  };

  /** Daveti kabul eder: kişi kuruma eklenir, davet silinir. */
  const joinInstitution = async (id, code, invite) => {
    const { uid, displayName } = auth.currentUser;
    const member = { role: invite.role, classes: invite.classes, name: displayName || invite.name, email: invite.email, invite: code };
    await service.commitBatch([
      { type: 'update', path: 'institutions', id, data: { [`members.${uid}`]: member, memberIds: service.listAdd(uid), lastChange: uid } },
      { type: 'delete', path: `institutions/${id}/invites`, id: code }
    ]);
    switchInstitution(id);
  };

  /** changes null ise kişi kurumdan çıkarılır. */
  const changeMember = (uid, changes) => service.update('institutions', institutionId, changes
    ? { [`members.${uid}`]: { ...currentInstitution.members[uid], ...changes }, lastChange: uid }
    : { [`members.${uid}`]: service.removeField(), memberIds: service.listRemove(uid), lastChange: uid });

  const me = currentInstitution?.members[currentUser?.uid];
  const billingReady = billing?.id === institutionId;

  const value = {
    role: me?.role,
    isManager: me?.role === 'owner' || me?.role === 'manager',
    myClasses: me?.classes || [],
    // Başka kurumun verisi geçiş anında görünmesin
    billing: billing && billingReady ? { ...billing, ...billingStatus(billing) } : null,
    joinInstitution,
    changeMember,
    currentUser,
    userProfile,
    institutions,
    currentInstitution,
    loading,
    error,
    signIn: (email, password) => signInWithEmailAndPassword(auth, email.trim(), password),
    register: async (name, email, password) => {
      const { user } = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await updateProfile(user, { displayName: name.trim() });
    },
    signOut: () => signOut(auth),
    resetPassword: (email) => sendPasswordResetEmail(auth, email.trim()),
    switchInstitution,
    createInstitution,
    updateInstitution: (id, data) => service.update('institutions', id, data)
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

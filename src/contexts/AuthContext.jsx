import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  signInWithEmailAndPassword, signOut, onAuthStateChanged, sendPasswordResetEmail
} from 'firebase/auth';
import { auth } from '../firebase/config';
import * as service from '../services/firestore';
import { byName } from '../utils/helpers';
import { errorMessage } from '../utils/errors';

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
        { where: [['adminIds', 'array-contains', user.uid]] }
      );
    });

    return () => { stopInstitutions(); stopAuth(); };
  }, []);

  const switchInstitution = (id) => {
    localStorage.setItem(SELECTED_KEY, id);
    setSelectedId(id);
  };

  const createInstitution = async ({ name, classes }) => {
    const id = await service.create('institutions', {
      name: name.trim(), classes, adminIds: [currentUser.uid]
    });
    switchInstitution(id);
  };

  const value = {
    currentUser,
    userProfile,
    institutions,
    currentInstitution: institutions.find((i) => i.id === selectedId) || institutions[0] || null,
    loading,
    error,
    signIn: (email, password) => signInWithEmailAndPassword(auth, email.trim(), password),
    signOut: () => signOut(auth),
    resetPassword: (email) => sendPasswordResetEmail(auth, email.trim()),
    switchInstitution,
    createInstitution,
    updateInstitution: (id, data) => service.update('institutions', id, data)
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

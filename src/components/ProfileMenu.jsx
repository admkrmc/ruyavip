import React from 'react';
import { useAuth } from '../contexts/AuthContext';
import { PHONE_CODE } from '../verification';
import { Link } from 'react-router-dom';
import { Baby, Building2, Check, LogOut, Settings, Smartphone } from 'lucide-react';

const ProfileMenu = ({ onClose, onOpenSettings }) => {
  const { currentUser, userProfile, institutions, currentInstitution, switchInstitution, signOut, canEdit } = useAuth();

  return (
    <>
      <div className="fixed inset-0 z-40" onClick={onClose} />
      <div className="absolute right-0 top-full mt-2 w-72 bg-white rounded-lg shadow-xl border border-gray-200 z-50">
        <div className="p-4 border-b border-gray-200">
          <h4 className="flex items-center gap-2 mb-3 font-semibold text-gray-800"><Building2 className="w-5 h-5 text-primary-600" /> Kurumlar</h4>
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {institutions.map((inst) => (
              <button
                key={inst.id}
                onClick={() => { switchInstitution(inst.id); onClose(); }}
                className="w-full flex items-center justify-between text-left p-3 rounded-lg hover:bg-primary-50 border border-gray-200 font-medium text-gray-800"
              >
                {inst.name}
                {inst.id === currentInstitution.id && <Check size={18} className="text-primary-600" />}
              </button>
            ))}
          </div>
        </div>
        <div className="p-2">
          {PHONE_CODE && !currentUser.phoneNumber && <Link to="/telefon" className="w-full flex items-center gap-2 px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-lg"><Smartphone className="w-5 h-5" /> Telefonumu Doğrula</Link>}
          {userProfile?.guardianOf?.length > 0 && <Link to="/veli" className="w-full flex items-center gap-2 px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-lg"><Baby className="w-5 h-5" /> Veli Ekranım</Link>}
          {canEdit('settings') && <button onClick={() => { onOpenSettings(); onClose(); }} className="w-full flex items-center gap-2 px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-lg">
            <Settings className="w-5 h-5" /> Kurum Ayarları
          </button>}
          <button onClick={signOut} className="w-full flex items-center gap-2 px-4 py-2 text-red-600 hover:bg-red-50 rounded-lg">
            <LogOut className="w-5 h-5" /> Çıkış Yap
          </button>
        </div>
      </div>
    </>
  );
};

export default ProfileMenu;

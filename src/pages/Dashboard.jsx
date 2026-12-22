import React, { lazy, Suspense, useState } from 'react';
import {
  LayoutDashboard, Bell, CreditCard, UtensilsCrossed, FileText, UserCheck, ChevronDown,
  Users, Building2, GraduationCap, UserCog, Settings as SettingsIcon, Menu, X
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import ProfileMenu from '../components/ProfileMenu';
import { DataState } from '../components/ui/Page';

/*
 * Henüz veritabanına bağlanmamış modüller bilerek menüde yok:
 * MessagingSystem, Gallery, ApprovalSystem, MedicineTracking,
 * ShuttleTracking, Newsletter, Analytics (hepsi src/components altında duruyor).
 */
const MENU = [
  { id: 'dashboard', label: 'Gösterge Paneli', icon: LayoutDashboard, page: lazy(() => import('../components/DashboardHome')) },
  { id: 'students', label: 'Öğrenciler', icon: GraduationCap, page: lazy(() => import('../components/StudentManagement')) },
  { id: 'parents', label: 'Veliler', icon: Users, page: lazy(() => import('../components/ParentManagement')) },
  { id: 'attendance', label: 'Yoklama', icon: UserCheck, page: lazy(() => import('../components/AttendanceManagement')) },
  { id: 'reports', label: 'Günlük Raporlar', icon: FileText, page: lazy(() => import('../components/DailyReports')) },
  { id: 'payments', label: 'Ödeme Takibi', icon: CreditCard, page: lazy(() => import('../components/PaymentManagement')) },
  { id: 'announcements', label: 'Duyurular', icon: Bell, page: lazy(() => import('../components/Announcements')) },
  { id: 'food-menu', label: 'Yemek Menüsü', icon: UtensilsCrossed, page: lazy(() => import('../components/FoodMenu')) },
  { id: 'staff', label: 'Personel', icon: UserCog, page: lazy(() => import('../components/StaffManagement')) },
  { id: 'settings', label: 'Kurum Ayarları', icon: SettingsIcon, page: lazy(() => import('../components/Settings')) }
];

const Dashboard = () => {
  const { currentUser, userProfile, currentInstitution } = useAuth();
  const [active, setActive] = useState('dashboard');
  const [profileOpen, setProfileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false); // yalnızca mobil

  const navigate = (id) => { setActive(id); setMenuOpen(false); };
  const Page = MENU.find((m) => m.id === active).page;
  const displayName = [userProfile?.firstName, userProfile?.lastName].filter(Boolean).join(' ') || currentUser.email;

  return (
    <div className="flex h-screen bg-gray-50">
      {menuOpen && <div className="fixed inset-0 z-30 bg-black/50 lg:hidden" onClick={() => setMenuOpen(false)} />}

      <aside className={`fixed lg:static inset-y-0 left-0 z-40 w-64 bg-white border-r border-gray-200 flex flex-col transition-transform lg:translate-x-0 lg:visible ${menuOpen ? 'translate-x-0' : '-translate-x-full invisible'}`}>
        <div className="p-6 border-b border-gray-200 flex items-center justify-between">
          <h1 className="text-2xl font-bold bg-gradient-to-r from-purple-600 to-pink-600 bg-clip-text text-transparent">Rüya VİP</h1>
          <button aria-label="Menüyü kapat" className="lg:hidden p-1" onClick={() => setMenuOpen(false)}><X /></button>
        </div>
        <nav className="flex-1 overflow-y-auto p-4">
          {MENU.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => navigate(id)}
              aria-current={active === id ? 'page' : undefined}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg mb-1 text-left transition-all ${
                active === id ? 'bg-gradient-to-r from-purple-600 to-pink-600 text-white shadow-lg' : 'text-gray-700 hover:bg-gray-100'
              }`}
            >
              <Icon className="w-5 h-5" /> {label}
            </button>
          ))}
        </nav>
      </aside>

      <div className="flex-1 flex flex-col overflow-hidden">
        <header className="bg-white border-b border-gray-200 px-4 md:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button aria-label="Menüyü aç" className="lg:hidden p-1" onClick={() => setMenuOpen(true)}><Menu /></button>
            <Building2 className="hidden sm:block w-6 h-6 shrink-0 text-purple-600" />
            <h2 className="text-lg md:text-xl font-semibold text-gray-800 truncate">{currentInstitution.name}</h2>
          </div>
          <div className="relative shrink-0">
            <button aria-label="Hesap menüsü" onClick={() => setProfileOpen(!profileOpen)} className="flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-gray-100">
              <span className="hidden md:block text-sm font-semibold text-gray-800">{displayName}</span>
              <span className="w-10 h-10 rounded-full bg-gradient-to-r from-purple-600 to-pink-600 flex items-center justify-center text-white font-semibold">
                {displayName[0].toLocaleUpperCase('tr')}
              </span>
              <ChevronDown className="w-4 h-4 text-gray-500" />
            </button>
            {profileOpen && <ProfileMenu onClose={() => setProfileOpen(false)} onOpenSettings={() => navigate('settings')} />}
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 md:p-6">
          <Suspense fallback={<DataState loading />}>
            <Page onNavigate={navigate} />
          </Suspense>
        </main>
      </div>
    </div>
  );
};

export default Dashboard;

import React, { Suspense, useState } from 'react';
import {
  LayoutDashboard, Bell, CreditCard, UtensilsCrossed, FileText, UserCheck, ChevronDown,
  Users, Building2, GraduationCap, UserCog, Settings as SettingsIcon, Menu, X, ShieldCheck, BadgeCheck, SprayCan, MessageSquare
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import NotificationBell from '../components/NotificationBell';
import ProfileMenu from '../components/ProfileMenu';
import { DataState } from '../components/ui/Page';
import { BrandName } from '../components/ui/BrandName';
import OwnerSupportChat from '../components/OwnerSupportChat';
import UrgentAlerts from '../components/UrgentAlerts';
import { useMessages } from '../hooks/useMessages';
import { useMyAreas } from '../hooks/useCleaning';
import { lazyPage } from '../utils/lazyPage';
import logo from '../assets/logo.svg';
import { formatDate } from '../utils/dateHelpers';

/*
 * Henüz veritabanına bağlanmamış modüller bilerek menüde yok:
 * Gallery, ApprovalSystem, MedicineTracking,
 * ShuttleTracking, Newsletter, Analytics (hepsi src/components altında duruyor).
 */
// module: görmek için gereken yetki (utils/permissions). Gösterge paneli ve mesajlar herkese açıktır.
const MENU = [
  { id: 'dashboard', label: 'Gösterge Paneli', icon: LayoutDashboard, page: lazyPage(() => import('../components/DashboardHome')) },
  { id: 'students', module: 'students', label: 'Öğrenciler', icon: GraduationCap, page: lazyPage(() => import('../components/StudentManagement')) },
  { id: 'parents', module: 'parents', label: 'Veliler', icon: Users, page: lazyPage(() => import('../components/ParentManagement')) },
  { id: 'messages', label: 'Mesajlar', icon: MessageSquare, page: lazyPage(() => import('../components/MessageCenter')) },
  { id: 'attendance', module: 'attendance', label: 'Yoklama', icon: UserCheck, page: lazyPage(() => import('../components/AttendanceManagement')) },
  { id: 'reports', module: 'dailyReports', label: 'Günlük Raporlar', icon: FileText, page: lazyPage(() => import('../components/DailyReports')) },
  { id: 'payments', module: 'payments', label: 'Ödeme Takibi', icon: CreditCard, page: lazyPage(() => import('../components/PaymentManagement')) },
  { id: 'announcements', module: 'announcements', label: 'Duyurular', icon: Bell, page: lazyPage(() => import('../components/Announcements')) },
  { id: 'food-menu', module: 'foodMenus', label: 'Yemek Menüsü', icon: UtensilsCrossed, page: lazyPage(() => import('../components/FoodMenu')) },
  { id: 'cleaning', module: 'cleaning', label: 'Temizlik', icon: SprayCan, page: lazyPage(() => import('../components/Cleaning')) },
  { id: 'staff', module: 'staff', label: 'Personel', icon: UserCog, page: lazyPage(() => import('../components/StaffManagement')) },
  { id: 'team', module: 'team', label: 'Ekip ve Yetkiler', icon: ShieldCheck, page: lazyPage(() => import('../components/TeamManagement')) },
  { id: 'subscription', module: 'subscription', label: 'Aboneliğim', icon: BadgeCheck, page: lazyPage(() => import('../components/Subscription')) },
  { id: 'settings', module: 'settings', label: 'Kurum Ayarları', icon: SettingsIcon, page: lazyPage(() => import('../components/Settings')) }
];

const usageNotice = ({ trial, closed, inGrace, daysLeft, closesAt }) => {
  if (closed) return `${trial ? 'Deneme süreniz' : 'Kullanım süreniz'} doldu. Kayıtlarınız duruyor; görebilir ve indirebilirsiniz, yeni kayıt eklenemez.`;
  if (inGrace) return `Paketinizin süresi doldu. ${formatDate(closesAt)} tarihine kadar kullanmaya devam edebilirsiniz.`;
  if (trial) return `Ücretsiz deneme: ${daysLeft} gün kaldı.`;
  return daysLeft <= 30 ? `Paketinizin bitmesine ${daysLeft} gün kaldı.` : null;
};

const Dashboard = () => {
  const { currentUser, userProfile, currentInstitution, isOwner, managedJobs, canView, myClasses, billing, support } = useAuth();
  const [selected, setActive] = useState(null);
  const { areas: myAreas, isCleaner } = useMyAreas();
  const inbox = useMessages();
  const [profileOpen, setProfileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false); // yalnızca mobil

  const navigate = (id) => { setActive(id); setMenuOpen(false); };
  const menu = MENU.filter((m) => !(support && m.id === 'messages')).filter((m) => !m.module || canView(m.module) || (m.id === 'cleaning' && (isCleaner || myAreas.length > 0)) || (m.id === 'team' && managedJobs.length > 0));
  const { id: active, page: Page } = menu.find((m) => m.id === (selected || (isCleaner && 'cleaning'))) || menu[0];
  const displayName = [userProfile?.firstName, userProfile?.lastName].filter(Boolean).join(' ') || currentUser.displayName || currentUser.email;
  const notice = usageNotice(billing);

  return (
    <div className="flex h-screen bg-gray-50">
      {isOwner && !support && <OwnerSupportChat />}
      {menuOpen && <div className="fixed inset-0 z-30 bg-black/50 lg:hidden" onClick={() => setMenuOpen(false)} />}

      <aside className={`fixed lg:static inset-y-0 left-0 z-40 w-64 bg-white border-r border-gray-200 flex flex-col transition-transform lg:translate-x-0 lg:visible ${menuOpen ? 'translate-x-0' : '-translate-x-full invisible'}`}>
        <div className="p-6 border-b border-gray-200 flex items-center justify-between">
          <h1 className="flex items-center gap-3 text-xl font-bold text-primary-800"><img src={logo} alt="" className="w-12 h-12" /><BrandName /></h1>
          <button aria-label="Menüyü kapat" className="lg:hidden p-1" onClick={() => setMenuOpen(false)}><X /></button>
        </div>
        <nav className="flex-1 overflow-y-auto p-4">
          {menu.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => navigate(id)}
              aria-current={active === id ? 'page' : undefined}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg mb-1 text-left transition-all ${
                active === id ? 'bg-gradient-to-r from-primary-600 to-primary-800 text-white shadow-lg' : 'text-gray-700 hover:bg-gray-100'
              }`}
            >
              <Icon className="w-5 h-5" /> {label}
              {id === 'messages' && inbox.waiting.length > 0 && <span className="ml-auto min-w-5 h-5 px-1 rounded-full bg-red-600 text-white text-xs font-bold flex items-center justify-center" aria-label={`${inbox.waiting.length} mesaj onayınızı bekliyor`}>{inbox.waiting.length}</span>}
            </button>
          ))}
        </nav>
      </aside>

      <div className="flex-1 flex flex-col overflow-hidden">
        <header className="bg-white border-b border-gray-200 px-4 md:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button aria-label="Menüyü aç" className="lg:hidden p-1" onClick={() => setMenuOpen(true)}><Menu /></button>
            <Building2 className="hidden sm:block w-6 h-6 shrink-0 text-primary-600" />
            <h2 className="text-lg md:text-xl font-semibold text-gray-800 truncate">{currentInstitution.name}</h2>
          </div>
          <div className="flex items-center gap-1 shrink-0">
          <NotificationBell key={currentInstitution.id} inbox={inbox} onOpenMessages={() => navigate('messages')} />
          <div className="relative">
            <button aria-label="Hesap menüsü" onClick={() => setProfileOpen(!profileOpen)} className="flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-gray-100">
              <span className="hidden md:block text-sm font-semibold text-gray-800">{displayName}</span>
              <span className="w-10 h-10 rounded-full bg-gradient-to-r from-primary-600 to-primary-800 flex items-center justify-center text-white font-semibold">
                {displayName[0].toLocaleUpperCase('tr')}
              </span>
              <ChevronDown className="w-4 h-4 text-gray-500" />
            </button>
            {profileOpen && <ProfileMenu onClose={() => setProfileOpen(false)} onOpenSettings={() => navigate('settings')} />}
          </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 md:p-6">
          <UrgentAlerts alerts={inbox.alerts} update={inbox.update} />
          {isOwner && notice && (
            <div role="status" className={`mb-4 px-4 py-3 rounded-lg flex flex-wrap items-center justify-between gap-2 text-sm ${billing.closed || billing.inGrace ? 'bg-red-50 text-red-800' : 'bg-blue-50 text-blue-800'}`}>
              {notice}
              {active !== 'subscription' && <button onClick={() => navigate('subscription')} className="font-semibold underline">Aboneliğim</button>}
            </div>
          )}
          {!isOwner && billing.closed && <div role="status" className="mb-4 px-4 py-3 rounded-lg text-sm bg-red-50 text-red-800">Kurumunuzun kullanım süresi doldu, yeni kayıt eklenemez. Kurucunuza bilgi verin.</div>}
          {!isOwner && !myClasses.length && canView('students') && <div role="status" className="mb-4 px-4 py-3 rounded-lg text-sm bg-yellow-50 text-yellow-800">Size henüz sınıf atanmadı. Kurucunuz “Ekip ve Yetkiler” sayfasından atayabilir.</div>}
          <Suspense fallback={<DataState loading />}>
            <Page onNavigate={navigate} />
          </Suspense>
        </main>
      </div>
    </div>
  );
};

export default Dashboard;

import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import ErrorBoundary from './components/ErrorBoundary';
import NoSchool from './components/NoSchool';
import AddPhone from './pages/AddPhone';
import ResetPassword from './pages/ResetPassword';
import Login from './pages/Login';
import Join from './pages/Join';
import FirmApp from './pages/FirmApp';
import JoinOwner from './pages/JoinOwner';
import JoinParent from './pages/JoinParent';
import Dashboard from './pages/Dashboard';
import ParentApp from './pages/ParentApp';
import SupportView from './pages/SupportView';
import { Button } from './components/ui/Button';
import { BrandName } from './components/ui/BrandName';
import logo from './assets/logo.svg';

/** parent: veli ekranı (/veli). Yalnızca veli olan kişi /dashboard adresinden de buraya düşer.
 * Kişinin göreceği ekranı hesabı belirler: firma, veli ya da kurumdaki göreviyle personel. */
const Main = ({ parent }) => {
  const { currentUser, isFirm, userProfile, currentInstitution, billing, loading, error, signOut } = useAuth();

  const isParent = userProfile?.guardianOf?.length > 0;
  if (loading || (currentUser && !userProfile) || (currentInstitution && !billing && !error)) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-primary-50 text-gray-600">
        <img src={logo} alt="" className="w-32 h-32 mb-4" />
        <p className="text-3xl font-bold text-primary-800 mb-6"><BrandName /></p>
        <div className="w-8 h-8 border-4 border-primary-600 border-t-transparent rounded-full animate-spin mb-3"></div>
        Yükleniyor...
      </div>
    );
  }
  if (!currentUser) return <Navigate to="/login" replace />;
  if (error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 p-6 text-center">
        <p role="alert" className="text-red-700">{error}</p>
        <div className="flex gap-3">
          <Button onClick={() => window.location.reload()}>Tekrar Dene</Button>
          <Button variant="outline" onClick={signOut}>Çıkış Yap</Button>
        </div>
      </div>
    );
  }
  if (isFirm) return <FirmApp />;
  if (isParent && (parent || !currentInstitution)) return <ParentApp />;
  if (!currentInstitution) return <NoSchool />;
  // key: kurum değişince açık form ve filtreler sıfırlanır
  return <Dashboard key={currentInstitution.id} />;
};

const App = () => (
  <ErrorBoundary>
    <Router>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/sifre" element={<ResetPassword />} />
          <Route path="/telefon" element={<AddPhone />} />
          <Route path="/davet/:institutionId/:code" element={<Join />} />
          <Route path="/destek/:institutionId" element={<SupportView />} />
          <Route path="/kurucu-davet/:code" element={<JoinOwner />} />
          <Route path="/veli-davet/:institutionId/:code" element={<JoinParent />} />
          <Route path="/veli" element={<Main parent />} />
          <Route path="/dashboard" element={<Main />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </AuthProvider>
    </Router>
  </ErrorBoundary>
);

export default App;

import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import ErrorBoundary from './components/ErrorBoundary';
import InstitutionSetup from './components/InstitutionSetup';
import Login from './pages/Login';
import Join from './pages/Join';
import Dashboard from './pages/Dashboard';
import { Button } from './components/ui/Button';
import { BrandName } from './components/ui/BrandName';
import logo from './assets/logo.svg';

const Main = () => {
  const { currentUser, currentInstitution, billing, loading, error, signOut } = useAuth();

  if (loading || (currentInstitution && !billing && !error)) {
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
  if (!currentInstitution) return <InstitutionSetup />;
  // key: kurum değişince açık form ve filtreler sıfırlanır
  return <Dashboard key={currentInstitution.id} />;
};

const App = () => (
  <ErrorBoundary>
    <Router>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login key="giris" />} />
          <Route path="/kayit" element={<Login key="kayit" isNew />} />
          <Route path="/davet/:institutionId/:code" element={<Join />} />
          <Route path="/dashboard" element={<Main />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </AuthProvider>
    </Router>
  </ErrorBoundary>
);

export default App;

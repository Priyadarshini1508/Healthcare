import React, { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ClinicProvider } from './context/ClinicContext';
import Sidebar from './components/Sidebar';
import TopHeader from './components/TopHeader';
import ToastContainer from './components/ui/ToastContainer';
import AppointmentDetailDrawer from './components/appointments/AppointmentDetailDrawer';

import Login from './pages/Login';
import AdminConsole from './pages/AdminConsole';
import AdminDashboard from './pages/AdminDashboard';
import AppointmentCalendar from './pages/AppointmentCalendar';
import AppointmentBooking from './pages/AppointmentBooking';
import AppointmentHistory from './pages/AppointmentHistory';
import PatientsDirectory from './pages/PatientsDirectory';
import PatientRegistration from './pages/PatientRegistration';
import PatientProfile from './pages/PatientProfile';
import DoctorManagement from './pages/DoctorManagement';
import DoctorProfile from './pages/DoctorProfile';
import NoShowPrediction from './pages/NoShowPrediction';
import Analytics from './pages/AnalyticsWithHistory';
import AIAssistant from './pages/AIAssistant';
import Reports from './pages/Reports';

function RoleGuard({ allowedRoles, children }) {
  const { user } = useAuth();
  const role = user?.role || 'staff';
  if (!allowedRoles.includes(role)) {
    return (
      <div className="max-w-lg mx-auto mt-16 bg-white rounded-2xl border border-[#E2E8F0] shadow-card p-8 text-center space-y-3">
        <p className="text-xs font-bold uppercase tracking-wider text-rose-600">
          Access Restricted
        </p>
        <h2 className="font-display text-lg font-bold text-[#172B3A]">
          This module is not available for the <span className="capitalize">{role}</span> role.
        </h2>
        <p className="text-xs text-[#64748B]">
          Allowed roles: {allowedRoles.join(', ')}. Contact an Admin if you need expanded access.
        </p>
      </div>
    );
  }
  return children;
}

function ProtectedShell() {
  const { isAuthenticated, authLoading } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#F7FAFA] flex items-center justify-center">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-[#0D9488] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-semibold text-[#64748B]">Connecting to MediFlow AI...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Login />;
  }

  return (
    <ClinicProvider>
      <div className="min-h-screen bg-[#F7FAFA] flex text-[#172B3A]">
        <Sidebar mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} />
        <div className="flex-1 flex flex-col min-w-0">
          <TopHeader onOpenMobile={() => setMobileOpen(true)} />
          <main className="flex-1 p-4 sm:p-6 lg:p-7 max-w-[1440px] w-full mx-auto">
            <Routes>
              <Route path="/" element={<Navigate to="/overview" replace />} />
              <Route path="/overview" element={<AdminDashboard />} />
              <Route path="/calendar" element={<AppointmentCalendar />} />
              <Route
                path="/book"
                element={
                  <RoleGuard allowedRoles={['admin', 'staff']}>
                    <AppointmentBooking />
                  </RoleGuard>
                }
              />
              <Route path="/history" element={<AppointmentHistory />} />
              <Route
                path="/patients"
                element={
                  <RoleGuard allowedRoles={['admin', 'staff']}>
                    <PatientsDirectory />
                  </RoleGuard>
                }
              />
              <Route
                path="/patients/register"
                element={
                  <RoleGuard allowedRoles={['admin', 'staff']}>
                    <PatientRegistration />
                  </RoleGuard>
                }
              />
              <Route
                path="/patients/:id"
                element={
                  <RoleGuard allowedRoles={['admin', 'staff']}>
                    <PatientProfile />
                  </RoleGuard>
                }
              />
              <Route path="/doctors" element={<DoctorManagement />} />
              <Route path="/doctors/:id" element={<DoctorProfile />} />
              <Route path="/no-show" element={<NoShowPrediction />} />
              <Route
                path="/analytics"
                element={
                  <RoleGuard allowedRoles={['admin', 'staff']}>
                    <Analytics />
                  </RoleGuard>
                }
              />
              <Route path="/assistant" element={<AIAssistant />} />
              <Route
                path="/reports"
                element={
                  <RoleGuard allowedRoles={['admin', 'staff']}>
                    <Reports />
                  </RoleGuard>
                }
              />
              <Route
                path="/admin"
                element={
                  <RoleGuard allowedRoles={['admin']}>
                    <AdminConsole />
                  </RoleGuard>
                }
              />
              <Route path="*" element={<Navigate to="/overview" replace />} />
            </Routes>
          </main>
        </div>
        <AppointmentDetailDrawer />
        <ToastContainer />
      </div>
    </ClinicProvider>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/*" element={<ProtectedShell />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

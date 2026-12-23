import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { Layout } from './components/Layout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { DashboardPage } from './pages/DashboardPage';
import { ResourcesPage } from './pages/ResourcesPage';
import { AlertsPage } from './pages/AlertsPage';
import { BlockedIpsPage } from './pages/BlockedIpsPage';
import { UsersPage } from './pages/UsersPage';
import { ReportsPage } from './pages/ReportsPage';
import { AuditLogsPage } from './pages/AuditLogsPage';
import { SettingsPage } from './pages/SettingsPage';
import { SecurityEnginePage } from './pages/SecurityEnginePage';
import { NetworkMapPage } from './pages/NetworkMapPage';
import { AccessRequestsPage } from './pages/AccessRequestsPage';
import { AccessHistoryPage } from './pages/AccessHistoryPage';
import { LabWorkspacePage } from './pages/LabWorkspacePage';
import { SuricataSearchPage } from './pages/SuricataSearchPage';
import { SearchPage } from './pages/SearchPage';
import { IncidentsPage } from './pages/IncidentsPage';
import { BackupsPage } from './pages/BackupsPage';
import { NotificationsPage } from './pages/NotificationsPage';

const GuestRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return null;
  return user ? <Navigate to="/dashboard" replace /> : <>{children}</>;
};

const RootRedirect: React.FC = () => {
  const { user, loading } = useAuth();
  if (loading) return null;
  return <Navigate to={user ? '/dashboard' : '/login'} replace />;
};

export const App: React.FC = () => {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<RootRedirect />} />
            <Route path="/login" element={<GuestRoute><LoginPage /></GuestRoute>} />
            <Route path="/register" element={<GuestRoute><RegisterPage /></GuestRoute>} />

            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <Layout><DashboardPage /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/notifications"
              element={
                <ProtectedRoute>
                  <Layout><NotificationsPage /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/search"
              element={
                <ProtectedRoute>
                  <Layout><SearchPage /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/resources"
              element={
                <ProtectedRoute>
                  <Layout><ResourcesPage /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/access-requests"
              element={
                <ProtectedRoute>
                  <Layout><AccessRequestsPage /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/access-history"
              element={
                <ProtectedRoute>
                  <Layout><AccessHistoryPage /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/lab-session/:id"
              element={
                <ProtectedRoute>
                  <Layout><LabWorkspacePage /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/alerts"
              element={
                <ProtectedRoute adminOnly>
                  <Layout><AlertsPage /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/incidents"
              element={
                <ProtectedRoute adminOnly>
                  <Layout><IncidentsPage /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/backups"
              element={
                <ProtectedRoute adminOnly>
                  <Layout><BackupsPage /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/suricata-search"
              element={
                <ProtectedRoute adminOnly>
                  <Layout><SuricataSearchPage /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/blocked-ips"
              element={
                <ProtectedRoute adminOnly>
                  <Layout><BlockedIpsPage /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/users"
              element={
                <ProtectedRoute adminOnly>
                  <Layout><UsersPage /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/reports"
              element={
                <ProtectedRoute adminOnly>
                  <Layout><ReportsPage /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/audit-logs"
              element={
                <ProtectedRoute adminOnly>
                  <Layout><AuditLogsPage /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/engine"
              element={
                <ProtectedRoute adminOnly>
                  <Layout><SecurityEnginePage /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/network-map"
              element={
                <ProtectedRoute adminOnly>
                  <Layout><NetworkMapPage /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/settings"
              element={
                <ProtectedRoute>
                  <Layout><SettingsPage /></Layout>
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<RootRedirect />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
};

export default App;

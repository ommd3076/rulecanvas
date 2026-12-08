import type { ReactNode } from 'react';
import { MotionConfig } from 'motion/react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { Spinner } from '@/components/panelui/spinner';
import { Toast } from '@/components/panelui/toast';
import { AuthProvider, useAuth } from '@/lib/auth-context';
import { AuditQueuePage } from '@/pages/AuditQueuePage';
import { DriftLabPage } from '@/pages/DriftLabPage';
import { GovernancePage } from '@/pages/GovernancePage';
import { LoginPage } from '@/pages/LoginPage';
import { OverviewPage } from '@/pages/OverviewPage';
import { PolicyStudioPage } from '@/pages/PolicyStudioPage';

function ProtectedLayout({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center gap-3 bg-background text-sm text-muted-foreground">
        <Spinner size="md" />
        <span>Verifying RuleCanvas session...</span>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <AppShell>{children}</AppShell>;
}

function PublicLoginRoute() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user) return <Navigate to="/" replace />;
  return <LoginPage />;
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <Toast.Provider position="bottom-right">
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<PublicLoginRoute />} />
              <Route
                path="/"
                element={
                  <ProtectedLayout>
                    <OverviewPage />
                  </ProtectedLayout>
                }
              />
              <Route
                path="/studio"
                element={
                  <ProtectedLayout>
                    <PolicyStudioPage />
                  </ProtectedLayout>
                }
              />
              <Route
                path="/policies/:id/studio"
                element={
                  <ProtectedLayout>
                    <PolicyStudioPage />
                  </ProtectedLayout>
                }
              />
              <Route
                path="/drift"
                element={
                  <ProtectedLayout>
                    <DriftLabPage />
                  </ProtectedLayout>
                }
              />
              <Route
                path="/policies/:id/drift"
                element={
                  <ProtectedLayout>
                    <DriftLabPage />
                  </ProtectedLayout>
                }
              />
              <Route
                path="/audit"
                element={
                  <ProtectedLayout>
                    <AuditQueuePage />
                  </ProtectedLayout>
                }
              />
              <Route
                path="/governance"
                element={
                  <ProtectedLayout>
                    <GovernancePage />
                  </ProtectedLayout>
                }
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </Toast.Provider>
    </MotionConfig>
  );
}

export default App;

import { Suspense } from 'react';
import { Navigate, Outlet, ScrollRestoration } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';
import { ErrorBoundary } from '../ui/ErrorBoundary';

export function PageLoader() {
  return (
    <div className="flex items-center justify-center min-h-screen bg-background">
      <div className="w-8 h-8 border-4 border-brand-pink border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

export function ProtectedRoute() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  return (
    <ErrorBoundary>
      <Suspense fallback={<PageLoader />}>
        <ScrollRestoration />
        <Outlet />
      </Suspense>
    </ErrorBoundary>
  );
}

export function AdminRoute() {
  const user = useAuthStore((s) => s.user);
  if (user?.role !== 'ADMIN') {
    return <Navigate to="/" replace />;
  }
  return <Outlet />;
}

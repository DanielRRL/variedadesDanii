/**
 * router/index.tsx — Application routing with React Router v6.
 *
 * Route groups:
 *
 *  PUBLIC — accessible without authentication:
 *    /                    → HomePage
 *    /login               → LoginPage
 *    /register            → RegisterPage
 *    /verify-email        → VerifyEmailPage (?token=)
 *    /verify-email-sent   → VerifyEmailSentPage
 *    /forgot-password     → ForgotPasswordPage
 *    /reset-password      → ResetPasswordPage (?token=)
 *    /catalogo            → CatalogPage
 *    /esencia/:id         → EssenceDetailPage
 *
 *  PROTECTED — require isAuthenticated === true:
 *    /carrito             → CartPage (checkout invitado o autenticado)
 *    /pago-pendiente      → PaymentPendingPage
 *    /pedido/:id          → OrderDetailPage (seguimiento invitado o propio)
 *    /perfil              → ProfilePage
 *
 *  ADMIN — require role === 'ADMIN':
 *    /admin               → AdminDashboardPage
 *    /admin/inventario    → AdminInventoryPage
 *    /admin/pedidos       → AdminOrdersPage
 *    /admin/clientes      → AdminClientsPage
 */

import { createBrowserRouter, Outlet, ScrollRestoration } from 'react-router-dom';
import { ErrorBoundary } from '../components/ui/ErrorBoundary';

// ── Lazy page imports (code-split per route) ──────────────────────────────────
import { lazy, Suspense } from 'react';

const HomePage              = lazy(() => import('../pages/HomePage'));
const LoginPage             = lazy(() => import('../pages/auth/LoginPage'));
const RegisterPage          = lazy(() => import('../pages/auth/RegisterPage'));
const VerifyEmailPage       = lazy(() => import('../pages/auth/VerifyEmailPage'));
const VerifyEmailSentPage   = lazy(() => import('../pages/auth/VerifyEmailSentPage'));
const ForgotPasswordPage    = lazy(() => import('../pages/auth/ForgotPasswordPage'));
const ResetPasswordPage     = lazy(() => import('../pages/auth/ResetPasswordPage'));
const CatalogPage           = lazy(() => import('../pages/CatalogPage'));
const EssenceDetailPage     = lazy(() => import('../pages/EssenceDetailPage'));
const ProductDetailPage     = lazy(() => import('../pages/ProductDetailPage'));

const CartPage             = lazy(() => import('../pages/CartPage'));
const PaymentPendingPage   = lazy(() => import('../pages/PaymentPendingPage'));
const OrdersListPage       = lazy(() => import('../pages/orders/OrdersListPage'));
const OrderDetailPage      = lazy(() => import('../pages/orders/OrderDetailPage'));
const ProfilePage          = lazy(() => import('../pages/ProfilePage'));
const FavoritesPage        = lazy(() => import('../pages/FavoritesPage'));
const GamesPage            = lazy(() => import('../pages/GamesPage'));
const MyGramsPage          = lazy(() => import('../pages/MyGramsPage'));
const NotFoundPage         = lazy(() => import('../pages/NotFoundPage'));
const PoliciesPage         = lazy(() => import('../pages/PoliciesPage'));

const AdminDashboardPage   = lazy(() => import('../pages/admin/AdminDashboardPage'));
const AdminInventoryPage   = lazy(() => import('../pages/admin/AdminInventoryPage'));
const AdminOrdersPage      = lazy(() => import('../pages/admin/AdminOrdersPage'));
const AdminOrderDetailPage = lazy(() => import('../pages/admin/AdminOrderDetailPage'));
const AdminClientsPage     = lazy(() => import('../pages/admin/AdminClientsPage'));
const AdminEssencesPage    = lazy(() => import('../pages/admin/AdminEssencesPage'));
const AdminLoyaltyPage     = lazy(() => import('../pages/admin/AdminLoyaltyPage'));
const AdminInvoicesPage    = lazy(() => import('../pages/admin/AdminInvoicesPage'));
const AdminProductsPage    = lazy(() => import('../pages/admin/AdminProductsPage'));
const AdminGamificationPage = lazy(() => import('../pages/admin/AdminGamificationPage'));
const AdminRedemptionsPage = lazy(() => import('../pages/admin/AdminRedemptionsPage'));
const AdminSalesPage        = lazy(() => import('../pages/admin/AdminSalesPage'));
const AdminRevenueReportPage = lazy(() => import('../pages/admin/AdminRevenueReportPage'));
const AdminLayout          = lazy(() => import('../pages/admin/AdminLayout'));

// ── Route guards ─────────────────────────────────────────────────────────────
import { PageLoader, ProtectedRoute, AdminRoute } from '../components/routing/RouteGuards';

// ── Router definition ─────────────────────────────────────────────────────────

export const router = createBrowserRouter([
  // ── Public routes ──────────────────────────────────────────────────────────
  {
    path: '/',
    element: (
      <ErrorBoundary>
        <Suspense fallback={<PageLoader />}>
          <>
            <ScrollRestoration />
            <Outlet />
          </>
        </Suspense>
      </ErrorBoundary>
    ),
    children: [
      { index: true,                 element: <HomePage /> },
      { path: 'login',               element: <LoginPage /> },
      { path: 'register',            element: <RegisterPage /> },
      { path: 'verify-email',        element: <VerifyEmailPage /> },
      { path: 'verify-email-sent',   element: <VerifyEmailSentPage /> },
      { path: 'forgot-password',     element: <ForgotPasswordPage /> },
      { path: 'reset-password',      element: <ResetPasswordPage /> },
      { path: 'catalogo',            element: <CatalogPage /> },
      { path: 'esencia/:id',         element: <EssenceDetailPage /> },
      { path: 'productos/:id',       element: <ProductDetailPage /> },
      { path: 'carrito',             element: <CartPage /> },
      { path: 'politicas/:policy',   element: <PoliciesPage /> },
      { path: 'pago-pendiente',      element: <PaymentPendingPage /> },
      { path: 'pedido/:id',          element: <OrderDetailPage /> },
    ],
  },

  // ── Protected routes (require login) ──────────────────────────────────────
  {
    element: <ProtectedRoute />,
    children: [
      { path: '/pedidos',           element: <OrdersListPage /> },
      { path: '/perfil',            element: <ProfilePage /> },
      { path: '/perfil/favoritos',   element: <FavoritesPage /> },
      { path: '/juegos',            element: <GamesPage /> },
      { path: '/mis-gramos',        element: <MyGramsPage /> },
    ],
  },

  // ── Admin routes (require role === 'ADMIN') ────────────────────────────────
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <AdminRoute />,
        children: [
          {
            element: <AdminLayout />,
            children: [
              { path: '/admin',                element: <AdminDashboardPage />   },
              { path: '/admin/inventario',     element: <AdminInventoryPage />   },
              { path: '/admin/pedidos',        element: <AdminOrdersPage />      },
              { path: '/admin/pedidos/:id',    element: <AdminOrderDetailPage /> },
              { path: '/admin/esencias',       element: <AdminEssencesPage />    },
              { path: '/admin/clientes',       element: <AdminClientsPage />     },
              { path: '/admin/fidelizacion',   element: <AdminLoyaltyPage />     },
              { path: '/admin/facturas',       element: <AdminInvoicesPage />    },
              { path: '/admin/productos',      element: <AdminProductsPage />    },
              { path: '/admin/gamificacion',   element: <AdminGamificationPage /> },
              { path: '/admin/canjes',         element: <AdminRedemptionsPage /> },
              { path: '/admin/ventas',         element: <AdminSalesPage /> },
              { path: '/admin/ganancias',      element: <AdminRevenueReportPage /> },
            ],
          },
        ],
      },
    ],
  },

  // ── Catch-all: 404 sin redirigir (evita soft-404) ──────────────────────────
  { path: '*', element: <NotFoundPage /> },
]);

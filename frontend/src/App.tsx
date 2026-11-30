import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from '@/auth/AuthContext'
import type { Role } from '@/lib/types'
import { Layout } from '@/components/Layout'
import { rolesFor } from '@/lib/access'
import { PortalPage } from '@/pages/portal/PortalPage'
import { ActivatePage } from '@/pages/ActivatePage'
import { EmptyState, Spinner } from '@/components/ui'
import { LoginPage } from '@/pages/LoginPage'
import { PatientsPage } from '@/pages/patients/PatientsPage'
import { PatientDetailPage } from '@/pages/patients/PatientDetailPage'
import { AppointmentsPage } from '@/pages/appointments/AppointmentsPage'
import { PlansPage } from '@/pages/treatments/PlansPage'
import { PlanDetailPage } from '@/pages/treatments/PlanDetailPage'
import { BillingPage, PatientBillingPage } from '@/pages/billing/BillingPage'
import { ReceiptPage } from '@/pages/billing/ReceiptPage'
import { DashboardPage } from '@/pages/dashboard/DashboardPage'
import { UsersPage } from '@/pages/users/UsersPage'
import { NotificationsPage } from '@/pages/notifications/NotificationsPage'
import { AuditPage } from '@/pages/audit/AuditPage'

/** Redirects to /login when signed out, and away from pages the role may not open. */
function RequireAuth({ roles }: { roles?: Role[] }) {
  const { user, loading, can } = useAuth()
  const location = useLocation()
  if (loading) return <Spinner className="min-h-screen items-center" />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  // Patients have their own portal; the clinic screens are never shown to them
  if (user.role === 'PATIENT' && !roles?.includes('PATIENT')) return <Navigate to="/portal" replace />
  if (roles && !can(...roles)) return <EmptyState title="คุณไม่มีสิทธิ์เข้าถึงหน้านี้" />
  return <Outlet />
}


export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/activate" element={<ActivatePage />} />
      <Route element={<RequireAuth roles={['PATIENT']} />}>
        <Route path="portal" element={<PortalPage />} />
        <Route path="portal/receipts/:id" element={<ReceiptPage portal />} />
      </Route>
      <Route element={<RequireAuth />}>
        <Route element={<Layout />}>
          <Route index element={<DashboardPage />} />
          <Route path="appointments" element={<AppointmentsPage />} />
          <Route path="patients" element={<PatientsPage />} />
          <Route path="patients/:id" element={<PatientDetailPage />} />
          <Route element={<RequireAuth roles={rolesFor('/treatments')} />}>
            <Route path="treatments" element={<PlansPage />} />
            <Route path="treatments/:id" element={<PlanDetailPage />} />
          </Route>
          <Route element={<RequireAuth roles={rolesFor('/billing')} />}>
            <Route path="billing" element={<BillingPage />} />
            <Route path="notifications" element={<NotificationsPage />} />
            <Route path="billing/patients/:id" element={<PatientBillingPage />} />
            <Route path="billing/receipts/:id" element={<ReceiptPage />} />
          </Route>
          <Route element={<RequireAuth roles={rolesFor('/users')} />}>
            <Route path="users" element={<UsersPage />} />
          </Route>
          <Route element={<RequireAuth roles={rolesFor('/audit')} />}>
            <Route path="audit" element={<AuditPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Route>
    </Routes>
  )
}

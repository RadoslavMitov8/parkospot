import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/useAuth'
import type { Role } from '../types/api'
import { EmptyState, LoadingState } from './feedback'
import { ShieldAlert } from 'lucide-react'

interface ProtectedRouteProps {
  /** If given, the user must have at least one of these roles. */
  roles?: Role[]
}

/** Wraps routes that need a signed-in user (and optionally a role). */
export function ProtectedRoute({ roles }: ProtectedRouteProps) {
  const { user, loading, hasRole } = useAuth()
  const location = useLocation()

  if (loading) return <LoadingState label="Проверяваме сесията ви..." />

  // Not signed in: go to login and come back here afterwards.
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />

  if (roles && !hasRole(...roles)) {
    return (
      <div className="container page">
        <EmptyState icon={<ShieldAlert size={40} aria-hidden="true" />} title="Нямате достъп до тази страница">
          Тази част от ParkingShare е достъпна само за собственици на паркоместа.
        </EmptyState>
      </div>
    )
  }

  return <Outlet />
}

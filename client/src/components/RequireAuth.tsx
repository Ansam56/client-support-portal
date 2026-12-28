import { Navigate, Outlet, useLocation } from 'react-router';
import { useCurrentUser } from '../app/hooks';
import type { Role } from '../types';

/**
 * Route guard - the frontend twin of requireAuth/requireRole on the server.
 * It only improves the UX (hides pages you can't use): the server still enforces every rule.
 */
export function RequireAuth({ roles }: { roles?: Role[] }) {
  const user = useCurrentUser();
  const location = useLocation();

  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/tickets" replace />;
  return <Outlet />;
}

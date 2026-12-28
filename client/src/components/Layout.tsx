import { useEffect } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router';
import { useAppDispatch, useCurrentUser } from '../app/hooks';
import { userRefreshed } from '../features/auth/authSlice';
import { logout, useMeQuery } from '../services/api';
import { isStaff } from '../types';
import { RoleBadge } from './Badges';

export function Layout() {
  const user = useCurrentUser();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();

  // Re-check the session on load: refreshes the stored user (e.g. a changed role)
  // and logs out automatically if the token has expired (401).
  const { data } = useMeQuery();
  useEffect(() => {
    if (data?.user) dispatch(userRefreshed(data.user));
  }, [data, dispatch]);

  if (!user) return null;

  function handleLogout() {
    dispatch(logout());
    navigate('/login');
  }

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <NavLink to="/tickets" className="brand">
            <span className="brand-mark" aria-hidden>✓</span>
            Support Portal
          </NavLink>
          <nav className="nav" aria-label="Main">
            <NavLink to="/tickets" end>Tickets</NavLink>
            {user.role === 'customer' && <NavLink to="/tickets/new">New ticket</NavLink>}
            {isStaff(user) && <NavLink to="/dashboard">Dashboard</NavLink>}
            {user.role === 'admin' && <NavLink to="/users">Users</NavLink>}
          </nav>
          <div className="userbox">
            <span className="name">{user.name}</span>
            <RoleBadge role={user.role} />
            <button className="btn btn-ghost btn-sm" onClick={handleLogout}>
              Log out
            </button>
          </div>
        </div>
      </header>
      <main className="container">
        <Outlet />
      </main>
    </>
  );
}

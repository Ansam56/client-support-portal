import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router';
import { Layout } from './components/Layout';
import { RequireAuth } from './components/RequireAuth';
import { LoginPage } from './features/auth/LoginPage';
import { RegisterPage } from './features/auth/RegisterPage';
import { DashboardPage } from './pages/DashboardPage';
import { NewTicketPage } from './pages/NewTicketPage';
import { TicketDetailPage } from './pages/TicketDetailPage';
import { TicketsPage } from './pages/TicketsPage';
import { UsersPage } from './pages/UsersPage';

// All routes in one place (like routes/web.php). Nested <Route>s share a layout,
// and RequireAuth guards everything inside it.
export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />

        <Route element={<RequireAuth />}>
          <Route element={<Layout />}>
            <Route path="/" element={<Navigate to="/tickets" replace />} />
            <Route path="/tickets" element={<TicketsPage />} />
            <Route path="/tickets/:id" element={<TicketDetailPage />} />

            <Route element={<RequireAuth roles={['customer']} />}>
              <Route path="/tickets/new" element={<NewTicketPage />} />
            </Route>
            <Route element={<RequireAuth roles={['agent', 'admin']} />}>
              <Route path="/dashboard" element={<DashboardPage />} />
            </Route>
            <Route element={<RequireAuth roles={['admin']} />}>
              <Route path="/users" element={<UsersPage />} />
            </Route>

            <Route path="*" element={
              <div className="card empty">Page not found. <Link to="/tickets">Go to tickets</Link></div>
            } />
          </Route>
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

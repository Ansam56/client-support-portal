import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { useAppDispatch, useCurrentUser } from '../../app/hooks';
import { errorMessage, useLoginMutation } from '../../services/api';
import { loggedIn } from './authSlice';

// Seeded demo accounts (see server/src/scripts/db-seed.ts). Shown to make trying the app easy.
const DEMO_ACCOUNTS = [
  { label: 'Customer', email: 'customer@example.com' },
  { label: 'Agent', email: 'agent@example.com' },
  { label: 'Admin', email: 'admin@example.com' },
];
const DEMO_PASSWORD = 'Password123!';

export function LoginPage() {
  const user = useCurrentUser();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const [login, { isLoading, error }] = useLoginMutation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  if (user) return <Navigate to="/tickets" replace />;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    try {
      // .unwrap() returns the data or throws the error, like a normal async call.
      const result = await login({ email, password }).unwrap();
      dispatch(loggedIn(result));
      const from = (location.state as { from?: string } | null)?.from ?? '/tickets';
      navigate(from, { replace: true });
    } catch {
      // the error is shown from the hook's `error` value
    }
  }

  return (
    <div className="auth-wrap">
      <div className="card auth-card">
        <div className="brand">
          <span className="brand-mark" aria-hidden>✓</span>
          Support Portal
        </div>
        <h1>Welcome back</h1>
        <p>Log in to see and manage your tickets.</p>

        {error && <div className="alert alert-error">{errorMessage(error)}</div>}

        <form onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="email">Email</label>
            <input id="email" type="email" autoComplete="email" required
              value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="password">Password</label>
            <input id="password" type="password" autoComplete="current-password" required
              value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <button className="btn btn-block" disabled={isLoading}>
            {isLoading ? 'Logging in…' : 'Log in'}
          </button>
        </form>

        <p className="hint" style={{ marginTop: 14 }}>
          New here? <Link to="/register">Create a customer account</Link>
        </p>

        <div className="demo-accounts">
          <span className="label">Try a demo account</span>
          <div className="buttons">
            {DEMO_ACCOUNTS.map((demo) => (
              <button key={demo.email} type="button" className="btn btn-secondary btn-sm"
                onClick={() => { setEmail(demo.email); setPassword(DEMO_PASSWORD); }}>
                {demo.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

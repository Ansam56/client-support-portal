import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { useAppDispatch, useCurrentUser } from '../../app/hooks';
import { errorMessage, useRegisterMutation } from '../../services/api';
import { loggedIn } from './authSlice';

export function RegisterPage() {
  const user = useCurrentUser();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [register, { isLoading, error }] = useRegisterMutation();
  const [form, setForm] = useState({ name: '', email: '', password: '' });

  if (user) return <Navigate to="/tickets" replace />;

  const update = (key: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    try {
      dispatch(loggedIn(await register(form).unwrap()));
      navigate('/tickets', { replace: true });
    } catch {
      // shown below via `error`
    }
  }

  return (
    <div className="auth-wrap">
      <div className="card auth-card">
        <div className="brand">
          <span className="brand-mark" aria-hidden>✓</span>
          Support Portal
        </div>
        <h1>Create an account</h1>
        <p>Open tickets and follow their progress.</p>

        {error && <div className="alert alert-error">{errorMessage(error)}</div>}

        <form onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="name">Name</label>
            <input id="name" required autoComplete="name" value={form.name} onChange={update('name')} />
          </div>
          <div className="field">
            <label htmlFor="email">Email</label>
            <input id="email" type="email" required autoComplete="email"
              value={form.email} onChange={update('email')} />
          </div>
          <div className="field">
            <label htmlFor="password">Password</label>
            <input id="password" type="password" required minLength={8} maxLength={72}
              autoComplete="new-password" value={form.password} onChange={update('password')} />
            <span className="hint">At least 8 characters.</span>
          </div>
          <button className="btn btn-block" disabled={isLoading}>
            {isLoading ? 'Creating account…' : 'Create account'}
          </button>
        </form>

        <p className="hint" style={{ marginTop: 14 }}>
          Already have an account? <Link to="/login">Log in</Link>
        </p>
      </div>
    </div>
  );
}

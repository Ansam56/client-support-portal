import { useState, type FormEvent } from 'react';
import { RoleBadge } from '../components/Badges';
import { errorMessage, useCreateUserMutation, useGetUsersQuery } from '../services/api';
import { ROLES, type Role } from '../types';
import { formatDateTime, humanize } from '../utils/format';

const EMPTY_FORM = { name: '', email: '', password: '', role: 'agent' as Role };

export function UsersPage() {
  const [roleFilter, setRoleFilter] = useState<Role | ''>('');
  const { data, isLoading, error } = useGetUsersQuery(roleFilter ? { role: roleFilter } : undefined);
  const [createUser, creation] = useCreateUserMutation();
  const [form, setForm] = useState(EMPTY_FORM);
  const [created, setCreated] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setCreated(null);
    try {
      const { user } = await createUser(form).unwrap();
      setCreated(`${user.name} was added as ${humanize(user.role).toLowerCase()}.`);
      setForm(EMPTY_FORM);
    } catch {
      // shown via creation.error
    }
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Users</h1>
          <p>Add agents and admins, and see everyone who uses the portal.</p>
        </div>
      </div>

      <div className="detail-grid">
        <section className="card" style={{ padding: 0 }}>
          <div className="card-title" style={{ padding: '16px 16px 0' }}>
            <h2>All users</h2>
            <select aria-label="Filter by role" style={{ width: 'auto' }} value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as Role | '')}>
              <option value="">All roles</option>
              {ROLES.map((r) => <option key={r} value={r}>{humanize(r)}</option>)}
            </select>
          </div>
          {isLoading ? (
            <div className="spinner">Loading users…</div>
          ) : error ? (
            <div className="alert alert-error" style={{ margin: 16 }}>{errorMessage(error)}</div>
          ) : (
            <table className="ticket-table">
              <thead>
                <tr><th>Name</th><th>Role</th><th className="hide-sm">Joined</th></tr>
              </thead>
              <tbody>
                {data?.users.map((u) => (
                  <tr key={u.id} style={{ cursor: 'default' }}>
                    <td className="col-title">
                      <div className="ticket-title">{u.name}</div>
                      <div className="ticket-sub">{u.email}</div>
                    </td>
                    <td><RoleBadge role={u.role} /></td>
                    <td className="hide-sm muted">{formatDateTime(u.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <form className="card" onSubmit={handleSubmit}>
          <div className="card-title"><h2>Add a team member</h2></div>
          {creation.error && <div className="alert alert-error">{errorMessage(creation.error)}</div>}
          {created && <div className="alert alert-info">{created}</div>}
          <div className="field">
            <label htmlFor="new-name">Name</label>
            <input id="new-name" required value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="new-email">Email</label>
            <input id="new-email" type="email" required value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="new-password">Temporary password</label>
            <input id="new-password" type="password" required minLength={8} maxLength={72}
              autoComplete="new-password" value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="new-role">Role</label>
            <select id="new-role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
              <option value="agent">Agent</option>
              <option value="admin">Admin</option>
              <option value="customer">Customer</option>
            </select>
          </div>
          <button className="btn btn-block" disabled={creation.isLoading}>
            {creation.isLoading ? 'Adding…' : 'Add user'}
          </button>
        </form>
      </div>
    </>
  );
}
